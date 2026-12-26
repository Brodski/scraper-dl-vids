const mysql = require('mysql2'); // mysql2 supports promise-based interface
const path = require('path');
const fs = require('fs');
const Vod = require(path.resolve(__dirname, "../../models/Vod"))
const Channel = require(path.resolve(__dirname, "../../models/Channel"))
// `../../` does not work on the lambda docker 🤷🏿, eg `const Channel = require("../../models/Channel")`

class DatabaseSingleton {
    constructor() {
        if (!DatabaseSingleton.instance) {
            console.log("DB SINGLETON HAS BEEN INIT!")
            // const certPath = path.resolve(__dirname, '../../cacert-2023-08-22.pem');
            // Fail the attempt quickly so a dead database still lets the page render.
            const rawPool = mysql.createPool({
                connectionLimit: 10,
                connectTimeout: 4000,
                database: process.env.DATABASE,
                host: process.env.DATABASE_HOST,
                user: process.env.DATABASE_USERNAME,
                password: process.env.DATABASE_PASSWORD,
                port: process.env.DATABASE_PORT,
                // ssl: {
                //     ca: fs.readFileSync(certPath),
                // }
            });
            rawPool.on('error', (error) => {
                console.error('MySQL pool error:', error.code || error.message);
                this.unavailable = true;
            });
            this.pool = rawPool.promise();
            this.unavailable = false;
            DatabaseSingleton.instance = this;
            console.log("process.env.DATABASE_HOST", process.env.DATABASE_HOST)
            console.log("process.env.DATABASE_USERNAME", process.env.DATABASE_USERNAME)
            console.log("process.env.DATABASE", process.env.DATABASE)
        }
        return DatabaseSingleton.instance;
    }

    // mysql2 resolves to [rows, fields]. Callers destructure that tuple, so a
    // connection failure has to resolve to an empty tuple instead of rejecting.
    async run(sqlQuery, params) {
        try {
            const result = await this.pool.query(sqlQuery, params);
            this.unavailable = false;
            return result;
        } catch (error) {
            console.error('Database query failed:', error.code || error.message);
            this.unavailable = true;
            return [[], undefined];
        }
    }

    async getAllTranscribedVods() {
        const sqlQuery = `
            SELECT *
            FROM Vods
            WHERE TranscriptStatus = 'completed'
            ORDER BY ChannelNameId ASC, TranscribeDate DESC;`;
        return this.run(sqlQuery);
    }

    async getVodById(vodId) {
        const sqlQuery = `
            SELECT *
            FROM Vods
            WHERE Id = ?;`;
        return this.run(sqlQuery, [vodId]);
    }

    async getChannel(nameId) {
        const sqlQuery = `
            SELECT *
            FROM Channels
            WHERE NameId = ?;`;
        return this.run(sqlQuery, [nameId]);
    }

    async getVods(nameId) {
        const sqlQuery = `
            SELECT *
            FROM Vods
            WHERE ChannelNameId = ? AND TranscriptStatus = 'completed'
            ORDER BY StreamDate DESC;`;
        return this.run(sqlQuery, [nameId]);
    }

    async getChannelsMetadataHomepage() {
        try {
            const sqlQuery = `
            SELECT 
                ChannelNameId, 
                COUNT(*) AS BroadcastCount,
                SUM(CASE WHEN TranscriptStatus = 'completed ' THEN 1 ELSE 0 END) AS CompletedCount
            FROM 
                Vods
            WHERE 
                StreamDate >= DATE_SUB(NOW(), INTERVAL 7 DAY)
            GROUP BY 
                ChannelNameId;
            `
            const [results] = await this.run(sqlQuery);
            if (this.unavailable) {
                return [];
            }
            let resultChannelObj = (results || []).map( chan => new Channel(chan));
            resultChannelObj.sort( (a,b) => {
                // first sort by viewMinutes, then by peviouwViewMinutes, then by followers
                return (b.viewMinutes - a.viewMinutes) || (b.previousViewMinutes - a.previousViewMinutes) ||  (b.followers - a.followers)
            })
            return resultChannelObj;
        } catch (error) {
            console.error('Error retrieving channels: ', error);
            this.unavailable = true;
            return [];
        } 

    }

    async getChannelsForHomepage() {
        try {
            // 1 Query and aggregate "Completed" transcripts and aggregate broadcasts
            // 2 Query from Channels where at least 1 vod has a complted Transcript
            const sqlQuery = `
            SELECT 
                c.*, 
                IFNULL(v.BroadcastCount, 0) AS BroadcastCount, 
                IFNULL(v.CompletedCount, 0) AS CompletedCount,
                IFNULL(v2.TotalCompletedCount, 0) AS TotalCompletedCount
            FROM 
                Channels c
            LEFT JOIN 
                (
                    SELECT 
                        ChannelNameId, 
                        COUNT(*) AS BroadcastCount,
                        SUM(CASE WHEN TranscriptStatus = 'completed' THEN 1 ELSE 0 END) AS CompletedCount
                    FROM 
                        Vods
                    WHERE 
                        StreamDate >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                    GROUP BY 
                        ChannelNameId
                ) v 
            ON 
                c.NameId = v.ChannelNameId
            LEFT JOIN 
                (
                    SELECT 
                        ChannelNameId, 
                        SUM(CASE WHEN TranscriptStatus = 'completed' THEN 1 ELSE 0 END) AS TotalCompletedCount
                    FROM 
                        Vods
                    GROUP BY 
                        ChannelNameId
                ) v2 
            ON 
                c.NameId = v2.ChannelNameId
            WHERE 
                EXISTS (
                    SELECT 1
                    FROM Vods v3
                    WHERE v3.ChannelNameId = c.NameId
                    AND v3.TranscriptStatus = 'completed'
                )
            ORDER BY 
                # c.CurrentRank ASC;
                c.ViewMinutes DESC, c.PreviousViewMinutes DESC, c.Followers DESC;
            `
            // ^ sorted by viewMinutes, then by peviouwViewMinutes, then by followers

            const [results] = await this.run(sqlQuery);
            if (this.unavailable) {
                return [[], []];
            }
            let resultChannelObj = (results || []).map( chan => new Channel(chan));
            // "streamed recently" = sully has watch time OR we have a vod from the last 7 days (VIP channels may have NULL sully stats)
            const isStreamedRecently = chan => chan.viewMinutes > 0 || chan.broadcastCount > 0;
            let channelsStreamed = resultChannelObj.filter( chan => isStreamedRecently(chan));
            let channelsZeroStreamed = resultChannelObj.filter( chan => !isStreamedRecently(chan));

            // resultChannelObj.sort( (a,b) => {
            //     return (b.viewMinutes - a.viewMinutes) || (b.previousViewMinutes - a.previousViewMinutes) ||  (b.followers - a.followers)
            // })

            return [channelsStreamed, channelsZeroStreamed];
        } catch (error) {
            console.error('Error retrieving channels: ', error);
            this.unavailable = true;
            return [[], []];
        } 
    }

    async query(sqlQuery) {
        const [results] = await this.run(sqlQuery);
        return results || [];
    }

    async close() {
        await this.pool.end();
    }




}

module.exports = DatabaseSingleton;

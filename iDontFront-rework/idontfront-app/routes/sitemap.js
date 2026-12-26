
const DatabaseSingleton = require("../controllers/helpers/DatabaseSingleton");
const Vod = require("../models/Vod");
const Channel = require("../models/Channel");

exports.sitemap = async (req, res) => {
    let vods = [];
    let channelsList = [];
    try {
        let db = new DatabaseSingleton;
        let [resultsVods] = await db.getAllTranscribedVods()
        let channelResult = db.unavailable ? [[], []] : await db.getChannelsForHomepage()
        let channelsStreamed = (channelResult && channelResult[0]) || []
        let channelsZeroStreamed = (channelResult && channelResult[1]) || []
        channelsList = [...channelsStreamed, ...channelsZeroStreamed]
        vods = (resultsVods || []).map( x => new Vod(x))
        if (db.unavailable) {
            res.set('Cache-Control', 'no-store');
        }
    } catch (error) {
        console.error('Sitemap database unavailable:', error);
        res.set('Cache-Control', 'no-store');
    }
    res.type("application/xml")
    // res.set('Cache-Control', `${res.getHeader("cache-control")}, s-maxage=3600`); // 1 hours
    res.render("../views/sitemap", {
        "vods": vods,
        "channels": channelsList
    }) 
}
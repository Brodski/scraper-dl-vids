const databaseSingleton = require("../controllers/helpers/DatabaseSingleton")

exports.homepage = async (req, res) => {
    const db = new databaseSingleton();
    let channelsStreamed = [];
    let channelsZeroStreamed = [];
    try {
        const result = await db.getChannelsForHomepage();
        if (Array.isArray(result)) {
            channelsStreamed = result[0] || [];
            channelsZeroStreamed = result[1] || [];
        }
    } catch (error) {
        console.error('Homepage database unavailable:', error);
        db.unavailable = true;
    }
    if (db.unavailable) {
        res.set('Cache-Control', 'no-store');
    }
    res.render("../views/homepage", {
        "channelsList": [...channelsStreamed, ...channelsZeroStreamed],
        "streamedCount": channelsStreamed.length,
        "dbUnavailable": !!db.unavailable,
    })
}
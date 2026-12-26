const { getChannelPage } = require("./channel");
const { getVodPage } = require("./vod");
const { getWordtreePage } = require("./wordtree");
const { getAnalysisPage } = require("./analysis");

exports.routeHelper = async (req, res) => { 
    let msg;
    try {
        //  ***************************************
        //  CHANNEL
        //  ***************************************
        if (req.params.id == null) {
            msg = await getChannelPage(req, res)
        }
        //  ***************************************
        //  CHANNEL - VOD 
        //  ***************************************
        if (req.params.id != null && !req.path.includes("/analysis") && !req.path.includes("/wordtree") ) {
            msg = await getVodPage(req, res);
        }
        //  ***************************************
        //  CHANNEL - VOD - WORDTREE
        //  ***************************************
        // if (req.params.id != null && req.path.includes("/wordtree")) {
        //     msg = await getWordtreePage(req, res);
        // }
        //  ***************************************
        //  CHANNEL - VOD - ANALYSIS
        //  ***************************************
        if (req.params.id != null && req.path.includes("/analysis")) {
            msg = await getAnalysisPage(req, res);
        }
    } catch (error) {
        console.error("Page render failed:", error);
        msg = "db_unavailable";
    }
    if (res.headersSent) {
        return;
    }
    if (msg == "db_unavailable") {
        // 200 plus no-store: CloudFront caches 503s for 10 minutes, which would pin this page after the database recovers.
        res.set('Cache-Control', 'no-store');
        res.status(200);
        res.render("../views/unavailable", {});
        return;
    }
    if (msg == "failed_helper") {
        res.status(404)
        res.render("../views/404", {})
    }
}


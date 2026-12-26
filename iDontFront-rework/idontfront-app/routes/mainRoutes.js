const express = require('express');
const router = express.Router();
const cFavicon = require("../controllers/favicon");
const cRobots = require("./robots");
const cAds = require("./ads");
const cSitemap = require("./sitemap");
const cHome = require("./home");
const routeHelper = require("./routeHelper");

// Express 4 does not catch a rejected async route, so the request would hang.
const guard = (handler) => async (req, res, next) => {
    try {
        await handler(req, res, next);
    } catch (error) {
        next(error);
    }
};

router.get(["/favicon.ico"], cFavicon.favicon);
router.get(["/robots.txt"], cRobots.robots);
router.get(["/ads.txt"], cAds.ads);
router.get(["/sitemap.xml"], guard(cSitemap.sitemap));

router.get(["/", "/index"], guard(cHome.homepage));
router.get(["/channel/:name", 
            "/channel/:name/:id", 
            // "/channel/:name/:id/wordtree"], 
            "/channel/:name/:id/analysis",],
            guard(routeHelper.routeHelper));


router.get('*', async (req, res) => {
    res.status(404)
    res.render("../views/404", {})
});
module.exports = { "mainRoutes": router }
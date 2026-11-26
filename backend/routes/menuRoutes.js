const express = require('express');
const { getPublicMenu } = require('../controllers/menuController');

const router = express.Router();
router.get('/menu', getPublicMenu);

module.exports = router;

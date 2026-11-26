const multer = require('multer');
const AppError = require('../utils/AppError');

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).single('image');

function uploadImage(req, res, next) {
  parser(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError('Image must be 5 MB or smaller', 400));
    }
    if (error instanceof multer.MulterError) {
      return next(new AppError('Invalid image upload', 400));
    }
    return next(error);
  });
}

module.exports = uploadImage;

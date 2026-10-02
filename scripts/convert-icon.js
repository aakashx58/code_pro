const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const input = path.join(__dirname, '..', 'assets', 'icon.svg');
const output = path.join(__dirname, '..', 'assets', 'icon.png');

sharp(input, { density: 300 })
  .resize(128, 128, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(output)
  .then(() => console.log('Created assets/icon.png (128x128)'))
  .catch(err => console.error('Error:', err));
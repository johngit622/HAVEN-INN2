const fs = require("fs").promises;

const readJson = (file) => fs.readFile(file, "utf8").then(JSON.parse);
const writeJson = (file, data) =>
  fs.writeFile(file, JSON.stringify(data, null, 2));

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

module.exports = {
  readJson,
  writeJson,
  ensureArray,
};

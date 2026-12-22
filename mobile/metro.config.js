// Bundle the same provider schemas and model list as the web app.
const path = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')
const config = getDefaultConfig(__dirname)
config.watchFolders = [...new Set([
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, '../src'),
  path.resolve(__dirname, '../public')
])]
module.exports = config

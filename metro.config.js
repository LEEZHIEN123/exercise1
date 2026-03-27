const { getDefaultConfig } = require('expo/metro-config');

// Use the default Expo Metro configuration without NativeWind/CSS interop.
const config = getDefaultConfig(__dirname);

module.exports = config;
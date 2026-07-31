/** @type {import("@capacitor/cli").CapacitorConfig} */
const capacitor_config = {
  appId: "com.promisearchive.app",
  appName: "약속 기록실",
  webDir: "dist",
  server: {
    androidScheme: "https",
    iosScheme: "https",
  },
};

export const appId = capacitor_config.appId;
export const appName = capacitor_config.appName;
export const webDir = capacitor_config.webDir;
export default capacitor_config;

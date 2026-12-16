// Copy this file to secrets.h and fill in your own values.
// secrets.h is listed in .gitignore, so your password is never uploaded.
#pragma once

const char* WIFI_NAME     = "YOUR_WIFI_NAME";      // 2.4 GHz networks only
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_URL    = "http://ma7rizi.pythonanywhere.com/api/readings";  // online server (or http://<laptop IP>:5000/api/readings locally)
const char* DEVICE_ID     = "pot-01";
const char* API_KEY       = "";  // same value as API_KEY on the server; leave empty if the server has none

// Optional: also send every reading to a second website (for example a teammate's copy).
// Delete these two lines to send to one website only.
// #define SERVER2_URL "http://second-site.pythonanywhere.com/api/readings"
// #define SERVER2_KEY "API_KEY of the second site"

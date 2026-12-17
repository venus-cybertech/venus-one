/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "3d85f718cf1baaad873ef207c804d2d9"
  }, {
    "url": "pwa-512x512.png",
    "revision": "6282e13aa08ac845804b29338b8b0aaa"
  }, {
    "url": "pwa-192x192.png",
    "revision": "128e042d758136c453de7271539b8134"
  }, {
    "url": "index.html",
    "revision": "62a1554eaa17f91dea8cadb00b33f16c"
  }, {
    "url": "favicon.ico",
    "revision": "bb6c4c47edc8816fdff96d027062574f"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "144b415620a11992e804fe1a4652e8fa"
  }, {
    "url": "assets/index-DMjurbJY.css",
    "revision": null
  }, {
    "url": "assets/index-C-Ikw9oJ.js",
    "revision": null
  }, {
    "url": "assets/chart-column-DsUGkJb7.js",
    "revision": null
  }, {
    "url": "assets/badge-check-n0_tqEiX.js",
    "revision": null
  }, {
    "url": "assets/StaffLoginScreen-38QcENNu.js",
    "revision": null
  }, {
    "url": "assets/StaffDashboard-CjxgkSIK.js",
    "revision": null
  }, {
    "url": "assets/StaffAttendanceCalendar-C-BAbZBz.js",
    "revision": null
  }, {
    "url": "assets/LeadManagerDashboard-BpM_tPsc.js",
    "revision": null
  }, {
    "url": "assets/LeadManagementWorkspace-BNo55rvV.js",
    "revision": null
  }, {
    "url": "assets/AdminLoginScreen-C6onaPvD.js",
    "revision": null
  }, {
    "url": "assets/AdminDashboard-DJgglY_E.js",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Services_Dashboard_c0874b2e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Services_Dashboard_1__79749203.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Services_App_Dashboard_59b0c704.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Service_Application_Dashboard_1__50b01637.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Profile_Dashboard_e3afc299.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Passport_Application_Mockup_4f561b95.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Mobile_Login_Screen_1e34f259.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Venus_One_Account_Creation_UI_817c8076.png",
    "revision": null
  }, {
    "url": "assets/aistudio/ChatGPT_Image_Sep_26__2026__12_39_38_PM__2__988f3f3f.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "144b415620a11992e804fe1a4652e8fa"
  }, {
    "url": "favicon.ico",
    "revision": "bb6c4c47edc8816fdff96d027062574f"
  }, {
    "url": "pwa-192x192.png",
    "revision": "128e042d758136c453de7271539b8134"
  }, {
    "url": "pwa-512x512.png",
    "revision": "6282e13aa08ac845804b29338b8b0aaa"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "3d85f718cf1baaad873ef207c804d2d9"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e8e5866c46e4f0aa3326afa92a71d906"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));

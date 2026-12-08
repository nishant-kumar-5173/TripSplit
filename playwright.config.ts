import {defineConfig,devices} from '@playwright/test';
const productionURL=process.env.TRIPSPLIT_E2E_BASE_URL;
export default defineConfig({
 testDir:'e2e',
 workers:1,
 use:{baseURL:productionURL??'http://127.0.0.1:4173',channel:process.env.PLAYWRIGHT_CHANNEL},
 projects:[
   {name:'desktop',use:{...devices['Desktop Chrome']}},
   {name:'tablet',use:{...devices['iPad (gen 7)'],defaultBrowserType:'chromium'}},
   {name:'mobile',use:{...devices['iPhone 13'],defaultBrowserType:'chromium'}},
   {name:'phone-375',use:{...devices['iPhone 13'],viewport:{width:375,height:667},defaultBrowserType:'chromium'}},
 ],
 webServer:productionURL?undefined:{
  command:'npm run dev',url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI,
  env:process.env.TRIPSPLIT_E2E_SHARED?{}:{VITE_SUPABASE_URL:'https://tripsplit-browser-test.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'test-only'}
 },
});

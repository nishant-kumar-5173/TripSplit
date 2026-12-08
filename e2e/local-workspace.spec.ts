import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {expect,test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('workspace renders and edits a persisted demo against local PostgreSQL',async({page,browserName},info)=>{
 test.setTimeout(60000);
 test.skip(browserName!=='chromium'||!!process.env.TRIPSPLIT_E2E_BASE_URL||!!process.env.TRIPSPLIT_E2E_SHARED,'Local PostgreSQL fixture only');
 const db=new PGlite();
 let snapshotUnavailable=false;
 const id='00000000-0000-4000-8000-000000000001';
 const uid={id,aud:'authenticated',role:'authenticated',is_anonymous:true,app_metadata:{},user_metadata:{},created_at:new Date().toISOString()};
 const encode=(value:object)=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const expiry=Math.floor(Date.now()/1000)+3600;
 const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:id,exp:expiry,aud:'authenticated'})+'.test';
 try{
  await db.exec(`
   create role authenticated; create role anon; create schema auth; create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select '00000000-0000-4000-8000-000000000001'::uuid $$;
   grant usage on schema auth to authenticated,anon;
  `);
  await db.query('insert into auth.users values($1)',[id]);
  for(const file of ['202612080001_core.sql','202612080002_trip_settings.sql','202612080003_lock_historical_allocations.sql','202612080004_reporting_indexes.sql'])await db.exec(readFileSync('supabase/migrations/'+file,'utf8'));
  await db.exec('set role authenticated');
  // Isolate test authentication and the HTTP transport. All trip RPCs execute the production SQL.
  await page.route('**/auth/v1/signup',route=>route.fulfill({json:{access_token:token,refresh_token:'test-only',expires_in:3600,expires_at:expiry,token_type:'bearer',user:uid}}));
  await page.route('**/rest/v1/rpc/**',async route=>{
   const name=new URL(route.request().url()).pathname.split('/').at(-1);
   const body=route.request().postDataJSON()??{};
   const methods={
     create_demo:{sql:'create_demo()',params:[]},
     trip_snapshot:{sql:'trip_snapshot($1)',params:[body.t]},
     trip_dashboard:{sql:'trip_dashboard()',params:[]},
     save_expense:{sql:'save_expense($1,$2)',params:[body.t,body.p]}
   };
   const method=methods[name as keyof typeof methods];
   if(name==='trip_snapshot'&&snapshotUnavailable){await route.fulfill({status:503,json:{message:'Temporary database failure'}});return}
   if(!method){await route.fulfill({status:404,json:{message:'RPC outside the test scenario'}});return}
   try{
    const result=await db.query<{response:unknown}>('select '+method.sql+' as response',method.params);
    await route.fulfill({json:result.rows[0].response});
   }catch(error){await route.fulfill({status:400,json:{message:String(error)}})}
  });
  await page.goto('/demo');
  await page.getByRole('button',{name:'Open Rajasthan demo'}).click();
  await expect(page.getByRole('heading',{name:'Rajasthan Trip'})).toBeVisible();
  await expect(page.getByText('₹12,600.00',{exact:true})).toBeVisible();
  const audit=(selector:string)=>new AxeBuilder({page}).include(selector).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  expect((await audit('#trip-content')).violations).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await page.screenshot({path:info.outputPath('workspace.png'),fullPage:true});
  await page.getByRole('link',{name:'1. Explore the route'}).click();
  await expect(page.getByRole('heading',{name:'Itinerary',exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('itinerary.png'),fullPage:true});
  await page.goBack();
  await page.getByRole('link',{name:'View analytics'}).click();
  await expect(page.getByRole('heading',{name:'Spend by category'})).toBeVisible();
  await expect(page.getByRole('table').getByRole('row',{name:/Neha/})).toContainText('₹300.00');
  await page.screenshot({path:info.outputPath('analytics.png'),fullPage:true});
  await page.goBack();
  await page.getByRole('link',{name:'3. Review transfers'}).click();
  await expect(page.getByRole('heading',{name:'3 suggested transfers'})).toBeVisible();
  await page.screenshot({path:info.outputPath('settlement.png'),fullPage:true});
  await page.goBack();
  await page.getByRole('link',{name:'2. Open Dinner to inspect Neha’s eligibility'}).click();
  await page.getByRole('button',{name:'Add expense',exact:true}).click();
  const addDialog=page.getByRole('dialog',{name:'Add expense'});
  await expect(addDialog.getByRole('button',{name:'Save expense'})).toBeInViewport();
  expect((await audit('dialog')).violations).toEqual([]);
  await page.screenshot({path:info.outputPath('add-expense.png')});
  await addDialog.getByRole('button',{name:'Close dialog'}).click();
  await page.getByRole('button',{name:/Dinner/}).click();
  await expect(page.getByText('Joined after this expense')).toBeVisible();
  await expect(page.getByRole('checkbox',{name:/^Neha /})).not.toBeChecked();
  await page.getByLabel('Expense title').fill('Group dinner');
  await page.getByRole('button',{name:'Save expense'}).click();
  await expect(page.getByRole('button',{name:/Group dinner/})).toBeVisible();
  snapshotUnavailable=true;
  await page.getByRole('button',{name:'Refresh trip'}).click();
  await expect(page.getByRole('alert')).toContainText('Temporary database failure');
  await expect(page.getByRole('button',{name:/Group dinner/})).toBeVisible();
  await expect(page.getByText('Trip refreshed',{exact:true})).toBeHidden();
  snapshotUnavailable=false;
  await page.getByRole('button',{name:'Refresh trip'}).click();
  await expect(page.getByText('Trip refreshed',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button',{name:/Group dinner/})).toBeVisible();
  if((page.viewportSize()?.width??1000)<740){
   const more=page.getByRole('button',{name:'More',exact:true});
   await more.click();
   await expect(page.getByRole('link',{name:'People',exact:true})).toBeFocused();
   await page.keyboard.press('Escape');
   await expect(more).toBeFocused();
   await more.click();
  }
  await page.getByRole('link',{name:'People',exact:true}).click();
  await expect(page.getByRole('heading',{name:'People',exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('people.png'),fullPage:true});
  await page.getByRole('link',{name:'My trips',exact:true}).click();
  await expect(page.getByRole('link',{name:/Rajasthan Trip/})).toBeVisible();
  await page.screenshot({path:info.outputPath('dashboard.png'),fullPage:true});
 }finally{await db.close()}
});

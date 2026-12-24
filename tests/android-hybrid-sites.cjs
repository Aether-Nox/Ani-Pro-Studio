// Shared public mobile fixtures. Keep these in a separate context from Ink.
const {chromium}=require('playwright-core');
const sites=[
  "https://mangaplus.shueisha.co.jp/viewer/1000486",
  "https://www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-0/viewer?title_no=95&episode_no=1",
  "https://www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-1/viewer?title_no=95&episode_no=2"
];
async function open(browser,url){
  if(!sites.includes(url))throw Error('Unknown public fixture');
  const page=await browser.newPage({
    viewport:{width:393,height:873},isMobile:true,hasTouch:true,
    userAgent:'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36'
  });
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForTimeout(5500);
  const expected=new URL(url),actual=new URL(page.url());
  const mobile=expected.hostname==='www.webtoons.com'&&actual.origin==='https://m.webtoons.com'&&
      actual.searchParams.get('title_no')===expected.searchParams.get('title_no')&&
      actual.searchParams.get('episode_no')===expected.searchParams.get('episode_no');
  if(actual.origin!==expected.origin&&!mobile)throw Error('Unexpected site redirect to '+actual.hostname);
  return page;
}
module.exports={chromium,sites,open};

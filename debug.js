const puppeteer = require('puppeteer');

(async () => {
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    // Catch console logs
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', error => console.log('PAGE ERROR:', error.message));
    page.on('requestfailed', request => console.log('REQUEST FAILED:', request.url(), request.failure().errorText));
    
    await page.goto('http://127.0.0.1:8080/index.html', { waitUntil: 'networkidle0' });
    
    // Get text content of body to see if it rendered anything
    const text = await page.evaluate(() => document.body.innerText);
    console.log('BODY TEXT:', text.substring(0, 100));
    
    await browser.close();
})();

"""Render our HTML social card with the same solid logo and fonts as the app."""
import os

from playwright.sync_api import sync_playwright
from browser_server import ROOT, serve

CARD = """
<!doctype html><html lang="en"><meta charset="utf-8">
<link rel="stylesheet" href="courtside/style.css">
<style>
body{background:#120a22;color:#fff9f1;text-align:center;overflow:hidden}
main{display:flex;align-items:center;justify-content:center;flex-direction:column;height:630px;
background:radial-gradient(ellipse at 50% 46%,#321a4f,transparent 66%)}
body>svg{position:absolute;inset:0;width:1200px;height:630px;z-index:0;stroke-opacity:.17;fill:none} main{position:relative}
h1{font:italic 700 108px/1 Barlow;margin:19px 0 21px;letter-spacing:-2px;text-transform:uppercase}
span{color:#cfba97}
p{font:700 26px Inter;color:#80e2d3;letter-spacing:1px;margin:0}
small{font:700 16px Inter;color:#cfba97;letter-spacing:4px;margin-top:60px;text-transform:uppercase}
</style>
<svg width="1200" height="630" fill="none" stroke="#cfba97" stroke-opacity=".31" stroke-width="2">
<defs>
 <pattern id="lights" width="11" height="11" patternUnits="userSpaceOnUse">
  <circle cx="4" cy="4" r="1.5" stroke="none" fill="#cfba97" opacity=".23"/>
 </pattern>
 <g id="end">
  <path d="M0 185h185v260H0" fill="url(#lights)"/>
  <circle cx="185" cy="315" r="86"/>
  <path d="M0 37h84C400 90 400 540 84 593H0M44 266v98"/>
  <circle cx="63" cy="315" r="16"/>
 </g>
</defs>
<use href="#end"/><use href="#end" transform="translate(1200 0) scale(-1 1)"/>
<path d="M600 0v630"/><circle cx="600" cy="315" r="92"/>
</svg>
<main><img src="assets/img/logos/mi.svg" width="262" height="110" alt="">
<h1>The Madness <span>Index</span></h1>
<p>Where March gets measured</p>
<small>TheMadnessIndex.com</small></main></html>
"""
with serve() as origin, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport={'width': 1200, 'height': 630})
    page.route(origin + 'card', lambda route: route.fulfill(content_type='text/html', body=CARD))
    page.goto(origin + 'card')
    page.evaluate('document.fonts.ready')
    page.evaluate('document.images[0].decode()')
    page.screenshot(path=ROOT / 'assets/img/mi-preview.png')
    browser.close()

"""Touch regression checks for the two MI entry points.

Run python3 -m pip install playwright and python3 -m playwright install chromium
once, then python3 scripts/check-mobile.py. Set CHROMIUM_PATH for a system browser.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_width(page):
    assert page.evaluate("document.documentElement.scrollWidth") <= page.viewport_size["width"], page.url
    assert page.locator("dialog[open]").evaluate_all("""dialogs => dialogs.every(dialog => {
      const box = dialog.getBoundingClientRect();
      return box.left >= -1 && box.right <= innerWidth + 1 &&
             box.top >= -1 && box.bottom <= innerHeight + 1;
    })"""), page.url


def setup(page):
    page.locator(".mi-entry-button").tap()
    page.locator(".mi-dataset-dd-trigger").tap()
    results = page.locator("#fieldPicker .picker-results")
    expect(results.locator("button")).to_have_count(15)
    results.get_by_text("2026", exact=True).tap()
    expect(page.locator("#compareBtn")).to_be_disabled()
    expect(page.locator("#roundSelectBtn")).to_be_disabled()
    page.locator("#fieldLeadersToggle").tap()
    card = page.locator(".mi-field-leader-card").first
    leader = card.inner_text()
    card.locator(".mi-field-leader-card-nav--next").tap()
    assert leader != card.inner_text()
    assert page.evaluate("""document.querySelector('#fieldLeadersGrid').getBoundingClientRect().bottom
        <= document.querySelector('#openBracket').getBoundingClientRect().top""")
    page.locator("#fieldLeadersToggle").tap()
    for side, school in (("B", "Michigan"), ("A", "Virginia")):
        page.locator(f"#team{side}SelectWrap .mi-team-dd-btn").tap()
        search = page.locator("#fieldPicker input")
        check_width(page)
        if side == "A":
            expect(results.get_by_text("Opponent")).to_have_count(1)
            search.fill("no such school")
            expect(results.locator("[role=status]")).to_be_visible()
        search.fill(school)
        if side == "B":
            search.press("ArrowDown")
            page.keyboard.press("Enter")
        else:
            results.locator("button").first.tap()
        expect(page.locator(f"#team{side}")).to_have_value(school)
    expect(page.locator("#compareBtn")).to_be_disabled()
    page.locator("#sandboxModeToggle").tap()
    expect(page.locator("#compareBtn")).to_be_enabled()
    page.locator("#sandboxModeToggle").tap()
    page.locator("#roundSelectBtn").tap()
    expect(results.locator("button")).to_have_count(1)
    results.get_by_text("Elite Eight").tap()
    for selector in ("#roundSelectBtn", "#compareBtn", "#fieldLeadersToggle"):
        assert page.locator(selector).bounding_box()["height"] >= 44, selector
    check_width(page)
    page.locator("#compareBtn").tap()
    expect(page.locator(".arena .school")).to_have_count(2)
    expect(page.locator(".arena")).to_contain_text("Virginia")
    expect(page.locator(".arena")).to_contain_text("Michigan")


def action(page, name):
    page.locator(f'[data-act="{name}"]:visible').first.tap()


def scorecard(page):
    action(page, "scorecard")
    jump = page.locator("#scoreJump")
    expect(jump).to_be_visible()
    state = page.url.partition("#")[2]
    assert state.startswith("mi=")
    assert page.locator("#scorecardNav").bounding_box()["height"] < 65
    for target in ("cindCard", "favCard", "interactionsSection", "summarySectionMobile", "postMatchupTop"):
        jump.select_option(target)
        if target == "summarySectionMobile" and page.viewport_size["width"] > 720:
            target = "summarySection"
        expect(page.locator("#" + target)).to_be_in_viewport()
        check_width(page)
    assert page.locator(".mi-core-table th, .mi-core-table td").evaluate_all(
        "cells => cells.every(cell => cell.scrollWidth <= cell.clientWidth + 2)")
    assert page.url.partition("#")[2] == state
    assert page.locator("#interactionsTable").evaluate(
        "table => table.getBoundingClientRect().right <= innerWidth")
    page.locator("#editMatchupBtn").tap()
    team = page.locator("#teamAQuickSelectWrap .mi-team-dd-btn")
    expect(team).to_contain_text("Virginia")
    check_width(page)
    team.press("Enter")
    expect(page.locator("#fieldPicker")).to_be_visible()
    page.keyboard.press("Escape")
    page.locator("#matchupQuickCancel").tap()
    page.locator("#backToMatchup").tap()
    expect(page.locator(".channel")).to_have_count(5)
    assert page.url.partition("#")[2] == state


def results(page):
    check_width(page)
    for index in range(5):
        action(page, f"explain{index}")
        expect(page.locator(f"#why{index}")).to_be_visible()
        check_width(page)
        action(page, f"explain{index}")
    for tool in ("math", "share", "team0", "log", "guide"):
        action(page, tool)
        expect(page.locator("dialog")).to_be_visible()
        if tool == "math":
            for tab in range(4):
                action(page, f"calc{tab}")
                check_width(page)
        check_width(page)
        page.keyboard.press("Escape")
    action(page, "theme")
    action(page, "bracket")
    for index in reversed(range(6)):
        action(page, f"round{index}")
        cards = page.locator(".gameCard")
        expect(cards).to_have_count(32 >> index)
        assert cards.evaluate_all("""cards => cards.every(card =>
          card.lastElementChild.getBoundingClientRect().bottom <= card.getBoundingClientRect().bottom + 1
        )"""), index
        check_width(page)
    action(page, "game0")
    action(page, "try")
    check_width(page)
    action(page, "apply")
    expect(page.locator(".status")).to_contain_text("You picked")
    action(page, "save")
    action(page, "undo")
    expect(page.locator(".status")).to_have_count(0)
    action(page, "saved")
    expect(page.locator(".savedRow")).to_contain_text("Scenario")
    action(page, "load0")
    expect(page.locator(".status")).to_contain_text("You picked")
    check_width(page)

    # Advance Siena again, then preview reversing its opening win. Cancelling
    # the preview must preserve the second-round pick.
    action(page, "bracket")
    action(page, "round1")
    action(page, "game32")
    action(page, "try")
    action(page, "apply")
    expect(page.locator(".status")).to_contain_text("You picked Siena")
    action(page, "bracket")
    action(page, "round0")
    action(page, "game0")
    action(page, "try")
    expect(page.locator("dialog .notice")).to_contain_text("Siena")
    check_width(page)
    page.keyboard.press("Escape")
    action(page, "bracket")
    action(page, "round1")
    action(page, "game32")
    expect(page.locator(".status")).to_contain_text("You picked Siena")


def run(browser, origin, width, height):
    context = browser.new_context(viewport={"width": width, "height": height}, has_touch=True,
                                  is_mobile=True, service_workers="block", reduced_motion="reduce")
    page = context.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    try:
        page.goto(origin)
        setup(page)
        scorecard(page)
        results(page)
        assert not errors, errors
        print(f"{width} x {height} passed", flush=True)
    finally:
        context.close()


if __name__ == "__main__":
    handler = partial(QuietHandler, directory=str(Path(__file__).resolve().parents[1]))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        chromium = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            for size in [(844, 390), (768, 1024), (320, 568), (390, 844), (430, 932)]:
                run(chromium, f"http://127.0.0.1:{server.server_port}/", *size)
        finally:
            chromium.close()
            server.shutdown()

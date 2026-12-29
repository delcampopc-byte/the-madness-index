"""Desktop and touch checks for setup, Courtside and the full scorecard.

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
    expect(page.locator("#welcome")).to_be_visible()
    check_width(page)
    action(page, "enter")
    expect(page.locator(".yearTile")).to_have_count(page.evaluate("Courtside.years.length"))
    check_width(page)
    action(page, "field2026")
    expect(page.locator(".leaderLine")).to_have_count(6)
    action(page, "explainLeader0")
    expect(page.locator("#definition0")).to_be_visible()
    expect(page.locator(".leaderLine").first.locator(".leadTeam:visible")).to_have_count(3)
    action(page, "fold")
    expect(page.locator("#rankings")).to_be_hidden()
    action(page, "fold")
    for side, school in ((1, "Michigan"), (0, "Virginia")):
        action(page, f"pick{side}")
        search = page.locator("#search")
        check_width(page)
        if side == 0:
            expect(page.locator("#options").get_by_text("Opponent")).to_have_count(1)
            search.fill("no such school")
            expect(page.locator("#options .empty")).to_be_visible()
        search.fill(school)
        if side == 1:
            search.press("ArrowDown")
            page.keyboard.press("Enter")
        else:
            page.locator("#options button").first.tap()
        expect(page.locator(f'[data-act="pick{side}"]')).to_contain_text(school)
    compare = page.locator(".compare")
    expect(compare).to_be_disabled()
    action(page, "sandbox")
    expect(compare).to_be_enabled()
    action(page, "sandbox")
    expect(compare).to_be_disabled()
    expect(page.locator('[data-act^="choose"]')).to_have_count(1)
    action(page, "chooseE8")
    for selector in (".roundPick", ".compare", ".fold"):
        assert page.locator(selector).first.bounding_box()["height"] >= 44, selector
    check_width(page)
    action(page, "compare")
    expect(page.locator(".arena .school")).to_have_count(2)
    expect(page.locator(".arena")).to_contain_text("Virginia")
    expect(page.locator(".arena")).to_contain_text("Michigan")
    assert page.evaluate("miLoadLog().length") == 1


def action(page, name):
    page.locator(f'[data-act="{name}"]:visible').first.tap()


def quick_guide(page, origin):
    loc = page.locator
    card = loc("#quickGuide")

    def check(step):
        expect(card).to_have_attribute("data-step", step)
        expect(loc("[data-guided]")).to_have_count(1)
        assert card.evaluate("""el => el.scrollWidth <= el.clientWidth + 1 &&
          [...el.querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44)""")
        check_width(page)

    def click(key):
        target = loc(f'[data-act="{key}"]:visible').first
        if page.viewport_size["width"] <= 960:
            target.tap()
        else:
            target.click()

    def menu(key):
        click("more")
        loc(f'dialog [data-act="{key}"]').press("Enter")
        expect(loc("dialog")).to_be_hidden()

    def state():
        return page.url, page.evaluate("""() => Object.fromEntries(Object.keys(localStorage)
          .filter(k => k !== 'mi.quickGuide').map(k => [k, localStorage[k]]))""")

    expect(card).to_have_count(0)
    click("enter")
    check("year")
    click("bracket")
    expect(card).to_contain_text("bracket")
    click("match")
    menu("tipsSkip")
    expect(card).to_have_count(0)
    page.reload()
    expect(loc(".yearTile").first).to_be_visible()
    expect(card).to_have_count(0)
    menu("tipsReplay")
    check("year")
    expect(card).to_be_focused()
    click("field2026")
    check("teams")
    click("pick1")
    page.keyboard.press("Escape")
    expect(loc("dialog")).to_be_hidden()
    check("teams")
    for side, name in [(1, "Virginia"), (0, "Iowa State")]:
        click("pick" + str(side))
        loc("#search").fill(name)
        loc("#options button").first.press("Enter")
        check("opponent" if side else "round")
    before = state()
    menu("tipsSkip")
    expect(card).to_have_count(0)
    menu("tipsReplay")
    check("round")
    assert before == state()
    click("chooseS16")
    expect(card).to_have_count(0)
    click("compare")
    check("pick")
    click("theme")
    check("pick")
    click("tipsPath")
    check("path")
    expect(card).to_be_focused()
    expect(loc(".path .cta")).to_be_in_viewport(ratio=0.95)
    before = state()
    click("try")
    page.keyboard.press("Escape")
    expect(loc("dialog")).to_be_hidden()
    check("path")
    assert before == state()
    click("try")
    click("apply")
    check("undo")
    scenario = state()
    click("tipsDone")
    expect(card).to_have_count(0)
    menu("tipsReplay")
    check("pick")
    page.keyboard.press("Escape")
    expect(card).to_have_count(0)
    assert scenario == state()
    click("undo")
    expect(loc(".status")).to_have_count(0)
    assert page.url == before[0]
    assert page.evaluate("miLoadLog().length") == 1
    page.reload()
    expect(loc(".summary")).to_be_visible()
    expect(card).to_have_count(0)
    # Simulate upgrading with existing history and no guide preference.
    page.evaluate("localStorage.removeItem('mi.quickGuide')")
    page.goto(origin)
    expect(loc(".yearTile").first).to_be_visible()
    expect(card).to_have_count(0)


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


def matchup_bar(page):
    """One row above the scoreboard, with the same keyboard and visual order."""
    compact = page.viewport_size["width"] <= 960
    bar = page.locator(".matchupBar")
    expect(page.locator(".resultTools")).to_have_count(1)
    tools = bar.locator(".resultTools button:visible")
    expected = (["seePath", "scorecard", "extraTools"] if compact else
                ["editSetup", "scorecard", "log", "home"])
    assert tools.evaluate_all("els => els.map(el => el.dataset.act)") == expected
    assert bar.evaluate("""el => {
        const row = el.getBoundingClientRect();
        const board = document.querySelector('.board').getBoundingClientRect();
        const gap = document.querySelector('.dashboard').getBoundingClientRect().top - board.bottom;
        const buttons = [...el.querySelectorAll('button')].filter(b => b.offsetWidth)
            .map(b => b.getBoundingClientRect());
        return row.bottom <= board.top && gap >= 8 && gap <= 16 &&
            buttons.every((b,i) => b.width >= 44 && b.height >= 44 &&
                b.top <= row.y + row.height / 2 && b.bottom >= row.y + row.height / 2 &&
                (!i || buttons[i - 1].right <= b.left + 1));
    }"""), page.url
    bar.locator(".crumb").focus()
    actions = ["undo", "save"] if bar.locator('[data-act="undo"]').is_visible() else ["save"]
    for name in expected + actions:
        page.keyboard.press("Tab")
        expect(bar.locator(f'[data-act="{name}"]')).to_be_focused()
    if compact:
        menu = bar.locator(".extraTools")
        menu.press("Enter")
        expect(page.locator("dialog .menuLine")).to_have_text(["Edit matchup", "Matchup log", "New matchup"])
        page.keyboard.press("Escape")
        expect(menu).to_be_focused()
    check_width(page)


def forecast(page, origin):
    """The pick, five style readings and saved state survive theme and team changes."""
    page.evaluate("localStorage.setItem('mi.quickGuide','done');localStorage.removeItem('mi-courtside')")
    page.emulate_media(color_scheme="dark")
    loc = page.locator
    base = origin + "matchup.html?year=2026&round=S16&"
    odds = loc(".forecastPct b")
    theme = loc('[data-act="theme"]')
    page.goto(base + "a=Virginia&b=Iowa%20State")
    expect(odds).to_have_text("52.1%")
    matchup_bar(page)
    expect(theme).to_have_attribute("aria-label", "Switch to light mode")
    expect(loc(".forecastWinner")).to_contain_text("Iowa State")
    expect(loc(".forecastGauge")).to_contain_text("Uncertainty about the winner")
    expect(loc(".forecastReason")).to_contain_text("Almost a toss-up")
    expect(loc(".totalPart")).to_contain_text("8.5 MI")
    expect(loc(".alt p")).to_contain_text("MI still picks Michigan")
    expect(loc(".diagrow")).to_have_count(5)
    owners = loc(".diagside").all_text_contents()
    assert owners.count("Virginia") == 3
    assert loc(".diagrow").evaluate_all("""items => items.every(el =>
        el.scrollWidth <= el.clientWidth + 1 && el.querySelector('b').getBoundingClientRect().right <= el.getBoundingClientRect().right)""")
    assert loc(".how").bounding_box()["y"] < loc(".diag").bounding_box()["y"]
    before = page.url
    loc('[data-act="explain0"]').press("Enter")
    expect(loc("#why0")).to_be_visible()
    theme.press("Enter")
    expect(theme).to_have_attribute("aria-label", "Switch to dark mode")
    expect(theme).to_be_focused()
    expect(loc("#why0")).to_be_visible()
    assert page.url == before
    expect(odds).to_have_text("52.1%")
    loc(".mathTrigger").press("Enter")
    expect(loc(".mathNote")).to_contain_text("8.4510 MI")
    expect(loc(".mathNote")).to_contain_text("8.4")
    expect(loc(".componentTable tbody tr:last-child td")).to_have_text(["29.1814", "37.6324"])
    check_width(page)
    page.keyboard.press("Escape")
    expect(loc(".mathTrigger")).to_be_focused()
    if page.viewport_size["width"] <= 960:
        loc(".pathJump").press("Enter")
        expect(loc(".path")).to_be_focused()
        expect(loc(".path")).to_be_in_viewport()
    page.goto(base + "a=Iowa%20State&b=Virginia")
    expect(odds).to_have_text("52.1%")
    expect(theme).to_have_attribute("aria-label", "Switch to dark mode")
    expect(loc(".forecastWinner")).to_contain_text("Iowa State")
    assert loc(".diagside").all_text_contents() == owners
    assert loc('[data-bar="0right"]').evaluate("el => el.getBoundingClientRect().width > 0")
    assert page.evaluate("miLoadLog().length") == 0
    check_width(page)
    page.goto(origin + "matchup.html?year=2011&a=West%20Virginia&b=Clemson&round=R64")
    expect(loc(".forecastWinner")).to_contain_text("West Virginia")
    matchup_bar(page)
    if loc(".extraTools").is_visible():
        loc(".extraTools").press("Enter")
    loc('[data-act="editSetup"]:visible').press("Enter")
    expect(loc(".chosen .school")).to_have_text(["West Virginia", "Clemson"], ignore_case=True)
    expect(loc(".compare")).to_be_enabled()
    page.emulate_media(color_scheme="light")


def results(page):
    check_width(page)
    for index in range(5):
        action(page, f"explain{index}")
        expect(page.locator(f"#why{index}")).to_be_visible()
        check_width(page)
        action(page, f"explain{index}")
    for tool in ("math", "share", "team0", "log", "guide"):
        overflow = tool == "log" and page.viewport_size["width"] <= 960
        if overflow:
            action(page, "extraTools")
            expect(page.locator("dialog")).to_contain_text("Edit matchup")
        action(page, tool)
        if tool == "log":
            expect(page.locator("#title")).to_have_text("Matchup log")
        expect(page.locator("dialog")).to_be_visible()
        if tool == "math":
            for tab in range(4):
                action(page, f"calc{tab}")
                check_width(page)
        check_width(page)
        page.keyboard.press("Escape")
        if overflow:
            expect(page.locator("#title")).to_have_text("Matchup tools")
            page.keyboard.press("Escape")
        expect(page.locator("dialog")).to_be_hidden()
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
    matchup_bar(page)
    action(page, "reset")
    expect(page.locator(".status")).to_have_count(0)
    expect(page.locator('.matchupBar [data-act="undo"]')).to_be_visible()
    matchup_bar(page)
    action(page, "undo")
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


def desktop(page, origin):
    def click(action_name):
        page.locator(f'[data-act="{action_name}"]:visible').first.click()

    page.locator("#enter").press("Enter")
    click("findYears")
    page.locator("#schoolQuery").fill("Virginia")
    page.locator(".schoolResult").first.click()
    page.locator(".schoolYear").filter(has_text="2026").click()
    expect(page.locator(".chosen")).to_contain_text("Virginia")
    expect(page.locator("#quickGuide")).to_have_attribute("data-step", "opponent")
    click("tipsSkip")
    page.goto(origin)
    click("resume")
    expect(page.locator(".chosen")).to_contain_text("Virginia")
    expect(page.locator("#quickGuide")).to_have_count(0)
    click("opponent")
    expect(page.locator(".chosen")).to_have_count(2)
    page.keyboard.press("Control+z")
    expect(page.locator(".chosen")).to_have_count(1)
    click("clear")
    click("opening")
    expect(page.locator(".firstGame")).to_have_count(32)
    click("openPair62")
    expect(page.locator(".compare")).to_be_enabled()
    click("clear")
    click("explainLeader0")
    page.locator(".leadTeam").first.click()
    click("opponent")
    names = page.locator(".chosen .school")
    before = names.all_inner_texts()
    page.locator(".leadTeam:visible:enabled").first.click()
    click("replace1")
    assert before != names.all_inner_texts()
    click("undoHome")
    assert before == names.all_inner_texts()
    click("share")
    draft = page.locator("textarea").input_value()
    page.goto(draft)
    expect(names).to_have_count(2)
    check_width(page)
    assert page.evaluate("miLoadLog().length") == 0
    click("sandbox")
    page.locator("#sandboxStage").select_option("S16")
    click("compare")
    expect(page.locator(".channel")).to_have_count(5)
    expect(page.locator('[data-act="try"]')).to_have_count(0)
    expect(page.locator("#quickGuide")).to_have_count(0)
    click("more")
    click("tipsReplay")
    click("tipsPath")
    expect(page.locator("#quickGuide")).to_contain_text("projected games")
    click("tipsDone")
    page.reload()
    expect(page.locator(".channel")).to_have_count(5)
    assert page.evaluate("miLoadLog().length === 1 && miLoadLog()[0].sandboxRound === 'S16'")
    click("home")
    click("log")
    click("history0")
    expect(page.locator(".channel")).to_have_count(5)
    click("scorecard")
    expect(page.locator("#miEvidenceToggle")).to_have_attribute("aria-expanded", "true")
    assert page.evaluate("SANDBOX_MODE && CURRENT_ROUND === 'S16'")
    check_width(page)


def run(browser, origin, width, height):
    touch = width <= 960
    context = browser.new_context(viewport={"width": width, "height": height}, has_touch=touch,
                                  is_mobile=touch, service_workers="block", reduced_motion="reduce")
    page = context.new_page()
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    try:
        page.goto(origin)
        quick_guide(page, origin)
        page.evaluate("localStorage.clear(); sessionStorage.clear()")
        forecast(page, origin)
        page.evaluate("localStorage.clear(); sessionStorage.clear()")
        page.goto(origin)
        if touch:
            setup(page)
            scorecard(page)
            results(page)
        else:
            desktop(page, origin)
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
            for size in [(1440, 900), (844, 390), (768, 1024), (320, 568), (390, 844), (430, 932)]:
                run(chromium, f"http://127.0.0.1:{server.server_port}/", *size)
        finally:
            chromium.close()
            server.shutdown()

"""Desktop and touch checks for setup, Courtside and the full scorecard.

Run python3 -m pip install playwright and python3 -m playwright install chromium
once, then python3 scripts/check-mobile.py. Set CHROMIUM_PATH for a system browser.
"""
import os
from browser_server import serve

from playwright.sync_api import expect, sync_playwright


def check_width(page):
    assert page.evaluate("document.documentElement.scrollWidth") <= page.viewport_size["width"], page.url
    assert page.locator("dialog[open]").evaluate_all("""dialogs => dialogs.every(dialog => {
      const box = dialog.getBoundingClientRect();
      return box.left >= -1 && box.right <= innerWidth + 1 &&
             box.top >= -1 && box.bottom <= innerHeight + 1;
    })"""), page.url


def touch_targets(page, selector):
    """Measure actual buttons, including targets with a smaller painted icon."""
    if page.viewport_size["width"] > 960:
        return
    targets = page.locator(selector)
    assert targets.count(), selector
    failures = targets.evaluate_all("""els => els.filter(el => {
        const box = el.getBoundingClientRect();
        if (!box.width && !box.height) return false;
        return box.width < 44 || box.height < 44 || el.scrollWidth > el.clientWidth + 1 ||
          (el.tagName === 'BUTTON' && !el.innerText.trim() && !el.getAttribute('aria-label')) ||
          (el.matches('input, select') && parseFloat(getComputedStyle(el).fontSize) < 16);
    }).map(el => [el.dataset.act || el.id || el.className, el.offsetWidth, el.offsetHeight])""")
    assert not failures, (page.viewport_size, page.url, failures)


def clear_search(page, search):
    clear = page.get_by_role("button", name="Clear search", exact=True)
    expect(clear).to_be_visible()
    touch_targets(page, ".searchField button, .searchField input")
    clear.tap()
    expect(search).to_have_value("")
    expect(search).to_be_focused()
    expect(clear).to_be_hidden()


def round_picker(page, origin):
    def check_row(count):
        expect(page.locator(".roundPick")).to_have_count(count)
        touch_targets(page, ".setupContext button, .roundPick, .roundHelp, #sandboxStage, .compare")
        expect(page.locator(".roundPick small")).to_have_count(0)
        page.evaluate("document.fonts.ready")
        assert page.locator(".roundOptions").evaluate("""row => {
          const buttons = [...row.querySelectorAll('.roundPick')];
          const top = buttons[0].getBoundingClientRect().top;
          return row.scrollWidth <= row.clientWidth + 1 && buttons.every(button => {
            const box = button.getBoundingClientRect();
            return Math.abs(box.top - top) < 1 && box.height >= 44 &&
              button.scrollWidth <= button.clientWidth + 1;
          });
        }"""), (page.viewport_size, page.url)

    def check_logos():
        expect(page.locator(".arena .team")).to_have_count(2)
        assert page.locator(".arena .team").evaluate_all("""teams => teams.every(team => {
          const paper = getComputedStyle(team, '::after');
          return paper.backgroundImage === 'none' && paper.backgroundColor === 'rgb(255, 255, 255)';
        })""")

    for pair, count in [("Michigan&b=Virginia", 2), ("Siena&b=Howard", 4), ("Florida&b=Alabama", 3)]:
        page.goto(origin + "?year=2026&a=" + pair)
        check_row(count)
        expect(page.locator(".compare")).to_be_disabled()
        page.locator(".roundHelp").press("Enter")
        expect(page.locator("dialog")).to_contain_text("Sandbox")
        expect(page.locator("dialog")).to_contain_text("2026 bracket")
        page.keyboard.press("Escape")
        expect(page.locator("dialog")).to_be_hidden()
        expect(page.locator(".compare")).to_be_disabled()
        page.locator('[data-act="sandbox"]').press("Enter")
        expect(page.locator("#sandboxStage")).to_be_visible()
        check_row(count)
    check_logos()
    page.locator('[data-act="chooseChamp"]').press("Enter")
    expect(page.locator("#sandboxStage")).to_have_count(0)
    check_row(3)
    page.locator(".compare").press("Enter")
    expect(page.locator(".channel")).to_have_count(5)
    check_logos()


def team_search(page, origin):
    page.goto(origin + "?year=2026&a=Kansas&b=Akron")
    page.locator('[data-act="pick0"]').click()
    search = page.locator("#search")
    if page.viewport_size["width"] <= 960:
        expect(search).not_to_be_focused()
        # Approximate the space above a phone keyboard without shrinking the layout viewport.
        page.evaluate("""() => {
          document.documentElement.style.setProperty('--visible-height', '328px');
          document.documentElement.classList.add('short-view');
        }""")
    else:
        expect(search).to_be_focused()
    search.focus()
    expect(page.locator(".teamOption:disabled")).to_have_count(2)
    assert page.locator("#options").evaluate("""list => {
      const bar = document.querySelector('.teamSearch');
      const top = bar.getBoundingClientRect().top;
      list.scrollTop = list.scrollHeight;
      return list.clientHeight >= 3 * 52 && list.scrollTop > 0 &&
             bar.getBoundingClientRect().top === top && list.scrollWidth <= list.clientWidth + 1;
    }"""), page.viewport_size
    if page.viewport_size["width"] <= 960:
        page.locator("#teamRegion").select_option("Midwest")
        search.fill("no matches")
        clear_search(page, search)
        expect(page.locator("#teamRegion")).to_have_value("Midwest")
        expect(page.locator(".teamOption")).to_have_count(16)
        touch_targets(page, ".teamOption, #teamRegion, dialog .circle")
        page.locator("#teamRegion").select_option("")
    search.fill("st johns")
    expect(page.locator(".teamOption").first).to_contain_text("St. John")
    search.fill("Gators")
    expect(page.locator(".teamOption").first).to_contain_text("Florida")
    search.press("Enter")
    expect(page.locator('[data-act="pick0"]')).to_contain_text("Florida")
    expect(page.locator(".compare")).to_be_disabled()


def setup(page):
    expect(page.locator("#welcome")).to_be_visible()
    expect(page.get_by_role("main")).to_have_count(1)
    check_width(page)
    action(page, "enter")
    expect(page.locator(".yearTile")).to_have_count(page.evaluate("Courtside.years.length"))
    action(page, "guide")
    season = page.locator("dialog details").filter(has_text="Which season am I viewing?")
    season.locator("summary").click()
    expect(season.get_by_text("cannot establish pre-tournament accuracy")).to_be_visible()
    check_width(page)
    action(page, "close")
    check_width(page)
    assert page.locator(".findYears").evaluate("""button =>
        button.getBoundingClientRect().bottom <= document.querySelector(".seasonList").getBoundingClientRect().top""")
    action(page, "findYears")
    query = page.locator("#schoolQuery")
    expect(page.locator(".schoolResult").first).to_be_visible()
    query.fill("Kansas")
    clear_search(page, query)
    action(page, "close")
    action(page, "field2026")
    expect(page.locator("main .foot")).to_have_count(0)
    expect(page.locator(".fold")).to_have_attribute("aria-expanded", "false")
    expect(page.locator("#rankings")).to_be_hidden()
    action(page, "fold")
    expect(page.locator("#rankings")).to_be_visible()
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
        expect(search).not_to_be_focused()
        check_width(page)
        if side == 0:
            expect(page.locator("#options").get_by_text("Opponent")).to_have_count(1)
            search.fill("no such school")
            expect(page.locator("#options .empty")).to_be_visible()
            action(page, "allTeams")
            expect(page.locator(".teamOption")).to_have_count(64)
        else:
            page.locator("#teamRegion").select_option("Midwest")
            search.fill("#1")
            expect(page.locator(".teamOption")).to_have_count(1)
            expect(page.locator(".teamOption")).to_contain_text("Michigan")
            page.locator("#teamRegion").select_option("")
        search.fill(school)
        if side == 1:
            search.press("ArrowDown")
            page.keyboard.press("Enter")
        else:
            page.locator("#options button").first.tap()
        expect(page.locator(f'[data-act="pick{side}"]')).to_contain_text(school)
    touch_targets(page, ".setupContext button, .leadTeam, .leadLabel, .fold")
    expect(page.locator('.smallActions [data-act="log"]')).to_have_accessible_name("Matchup log")
    expect(page.locator('.smallActions [data-act="undoHome"]')).to_have_accessible_name("Undo last change")
    action(page, "clear")
    expect(page.locator(".chosen")).to_have_count(0)
    action(page, "undoHome")
    expect(page.locator(".chosen")).to_have_count(2)
    expect(page.locator(".roundContext")).to_contain_text("Elite Eight")
    compare = page.locator(".compare")
    expect(compare).to_be_disabled()
    action(page, "sandbox")
    expect(page.locator(".roundContext")).to_contain_text("outside the bracket")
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
    expect(loc(".litMark")).to_be_visible()
    click("enter")
    check("year")
    # The welcome screen always uses Night Game. A fresh session also starts
    # in dark mode after entry, even on a device with a light preference.
    theme = loc('[data-act="theme"]')
    expect(theme).to_have_attribute("aria-label", "Switch to light mode")
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme") == "dark"
    expect(loc(".yearTile strong")).to_have_text([str(y) for y in page.evaluate("Courtside.years")])
    click("theme")
    expect(theme).to_have_attribute("aria-label", "Switch to dark mode")
    click("bracket")
    expect(card).to_contain_text("bracket")
    click("match")
    menu("tipsSkip")
    expect(card).to_have_count(0)
    page.reload()
    expect(loc(".yearTile").first).to_be_visible()
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme") == "light"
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
    expect(theme).to_have_attribute("aria-label", "Switch to dark mode")
    click("theme")
    expect(theme).to_have_attribute("aria-label", "Switch to light mode")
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
    """The native scorecard keeps the current pair, browser history and log."""
    loc = page.locator
    before = page.url
    log = page.evaluate("miLoadLog()")
    expect(loc(".foot button")).to_have_count(0)
    expect(loc('header [data-act="guide"]')).to_be_visible()
    for i, term in [(1, "Seed"), (2, "Résumé")]:
        loc(f'.part[data-act="metric{i}"]').press("Enter")
        expect(loc("#title")).to_have_text(term + " contribution")
        expect(loc(f'[data-act="calc{i}"]')).to_have_attribute("aria-pressed", "true")
        expect(loc("dialog .stats tbody tr")).to_have_count(0 if i == 1 else 4)
        check_width(page)
        page.keyboard.press("Escape")
        expect(loc(f'[data-act="metric{i}"]')).to_be_focused()
    loc(".forecastGauge").press("Enter")
    expect(loc("#title")).to_have_text("Matchup volatility")
    expect(loc("dialog[open]")).to_contain_text("Volatility measures uncertainty about the winner.")
    page.keyboard.press("Escape")
    expect(loc(".forecastGauge")).to_be_focused()
    loc(".scorecardTool").press("Enter")
    expect(loc(".scView h1")).to_have_text("Full scorecard")
    assert "matchup.html?" in page.url and "view=scorecard" in page.url
    assert page.url.partition("#")[2] == before.partition("#")[2]
    expect(loc(".scTable").first.locator("tbody tr")).to_have_count(8)
    loc(".scFold summary").press("Enter")
    expect(loc(".scFold table").first).to_be_visible()
    check_width(page)
    touch_targets(page, ".scActions button, .scSections button, .blockhead [data-act=math]")
    expect(loc('.scActions [data-act="editSetup"]')).to_have_accessible_name("Edit matchup")
    tabs = loc(".scSections button")
    tabs.nth(1).click()
    for term in ("Tournament Identity", "Seed Fit", "Profile Marks"):
        expect(loc(".scProfile h3").filter(has_text=term)).to_have_count(2)
    check_width(page)
    loc(".scMark").first.press("Enter")
    expect(loc(".scEntries p")).to_be_visible()
    page.keyboard.press("Escape")
    expect(loc(".scMark").first).to_be_focused()
    loc('[data-act="glossary"]').press("Enter")
    search = loc(".scDictionary input")
    if page.viewport_size["width"] <= 960:
        expect(search).not_to_be_focused()
        expect(loc('dialog [data-act="close"]')).to_be_focused()
        search.fill("seed")
        clear_search(page, search)
    else:
        expect(search).to_be_focused()
    for term in ("Final Delta", "weighted baseline", "opponent effective FG%", "Free throws per 100 shots",
                 "Turnovers forced", "Opponent free throws per 100 shots"):
        search.fill(term)
        expect(loc(".scEntries section").first).to_be_visible()
    search.fill("resume")
    expect(loc(".scEntries")).to_contain_text("Résumé")
    search.fill("Tilt")
    expect(loc(".scEntries h3")).to_have_text("Tilt")
    expect(loc(".scEntries")).to_contain_text("before rounding")
    search.fill("no such stat")
    expect(loc(".scDictionary")).to_contain_text("No terms found")
    search.fill("")
    page.keyboard.press("Escape")
    tabs.nth(2).click()
    expect(loc("#scBody")).to_contain_text("Quadrant 4")
    check_width(page)
    tabs.nth(3).click()
    expect(loc(".diagrow")).to_have_count(5)
    loc(".diagrow").first.press("Enter")
    expect(loc(".evidence:visible").first).to_be_visible()
    check_width(page)
    loc('.scActions [data-act="returnMatch"]').click()
    expect(loc(".scorecardTool")).to_be_focused()
    assert page.url == before
    # A channel opened on the scorecard stays expanded on return.
    expect(loc(".diagrow").first).to_have_attribute("aria-expanded", "true")
    loc(".diagrow").first.press("Enter")
    assert page.evaluate("miLoadLog()") == log


def scorecard_links(page, origin):
    loc = page.locator
    # Native and past URLs must all resolve to the same current forecast.
    for path in ("detail.html", "scorecard.html", "index.html"):
        page.goto(origin + path + "?year=2026&a=Gonzaga&b=Duke&round=Champ&view=scorecard&expand=1")
        expect(loc(".scDecision")).to_contain_text("MI picks Duke · 59.7%")
        expect(loc(".scNumber b")).to_have_text(["52.9", "92.3"])
        expect(loc(".scTitle")).to_contain_text("Championship")
        assert "/matchup.html?" in page.url
        expect(loc("#preMatchupHub, #miEvidenceToggle")).to_have_count(0)
        check_width(page)
    state = page.url.partition("#")[2]
    page.goto(origin + "detail.html?year=2026&view=scorecard#" + state)
    expect(loc(".scNumber b")).to_have_text(["52.9", "92.3"])
    assert page.url.partition("#")[2] == state
    loc('header [data-act="share"]').click()
    with page.expect_download() as download:
        loc(".scDownload").click()
    assert download.value.suggested_filename == "MI-2026-gonzaga-vs-duke.png"
    png = download.value.path().read_bytes()
    assert png.startswith(b"\x89PNG")
    assert int.from_bytes(png[16:20], "big") == 1200
    assert int.from_bytes(png[20:24], "big") == 630
    page.keyboard.press("Escape")
    loc(".scActions [data-act=returnMatch]").click()
    expect(loc(".forecast")).to_contain_text("59.7%")
    loc("header [data-act=more]").click()
    loc("dialog [data-act=scorecard]").click()
    expect(loc(".scHero")).to_be_visible()
    page.go_back()
    expect(loc(".forecast")).to_be_visible()
    page.go_forward()
    expect(loc(".scHero")).to_be_visible()
    assert page.evaluate("miLoadLog().length") == 0
    page.goto(origin + "scorecard.html?year=2011&a=West%20Virginia&b=Clemson&round=R64")
    loc(".scSections button").nth(1).click()
    expect(loc("#scBody")).to_contain_text("No earlier same-seed comparison")
    page.goto(origin + "detail.html?year=2026&a=Missing&b=Duke&round=Champ")
    expect(loc(".recover")).to_contain_text("could not be opened")


def check_header(page):
    """Primary navigation can wrap at increased text sizes without losing actions."""
    try:
        for size in (100, 150, 200):
            page.evaluate("size => document.documentElement.style.fontSize = size + '%'", size)
            assert page.locator("header .top").evaluate("""header => {
                const visible = [...header.querySelectorAll("button")].filter(el => el.offsetWidth);
                const rects = visible.map(el => el.getBoundingClientRect());
                return visible.every((el,i) => {
                    const a = rects[i];
                    return el.scrollWidth <= el.clientWidth + 1 && a.width >= 44 && a.height >= 44 &&
                        a.left >= -1 && a.right <= innerWidth + 1 && rects.slice(i+1).every(b =>
                            a.right <= b.left+1 || b.right <= a.left+1 || a.bottom <= b.top+1 || b.bottom <= a.top+1);
                });
            }"""), (page.viewport_size, size)
    finally:
        page.evaluate("document.documentElement.style.removeProperty('font-size')")


def matchup_bar(page):
    """One row above the scoreboard, with the same keyboard and visual order."""
    compact = page.viewport_size["width"] <= 960
    bar = page.locator(".matchupBar")
    touch_targets(page, ".matchupBar button, .blockhead button, .diagrow, .upsetCue")
    expect(page.locator(".resultTools")).to_have_count(1)
    tools = bar.locator(".resultTools button:visible")
    expected = (["seePath", "scorecard", "extraTools"] if compact else
                ["editSetup", "scorecard", "log", "home"])
    assert tools.evaluate_all("els => els.map(el => el.dataset.act)") == expected
    assert tools.evaluate_all("""els => els.every(el => {
        const s = getComputedStyle(el);
        return parseFloat(s.borderTopWidth) > 0 && s.backgroundColor !== 'rgba(0, 0, 0, 0)';
    })""")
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
        expect(menu.locator("svg")).to_be_visible()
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
    check_header(page)
    expect(theme).to_have_attribute("aria-label", "Switch to light mode")
    expect(loc(".forecastWinner")).to_contain_text("Iowa State")
    expect(loc(".forecastGauge")).not_to_contain_text("Uncertainty about the winner")
    expect(loc(".forecastGauge")).to_have_accessible_description("Uncertainty about the winner. Learn more")
    expect(loc(".forecastReason")).to_contain_text("Almost a toss-up")
    expect(loc(".forecastGauge small")).to_have_text("Higher means a closer call")
    expect(loc(".nonScore")).to_contain_text("No effect on the pick")
    # Virginia's résumé narrows Iowa State's lead. Show one minus sign in
    # either layout, next to the term on desktop or the value on phones.
    assert loc(".parts .part").nth(2).inner_text().count("−") == 1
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
    page.goto(origin + "matchup.html?year=2026&a=Alabama&b=Missouri&round=F4")
    expect(odds).to_have_text("65.9%")
    expect(loc(".forecastReason strong")).to_have_text("Narrow Tilt.")
    loc(".forecastWinner").press("Enter")
    expect(loc(".deltaResult .eyebrow")).to_have_text("Narrow Tilt")
    page.keyboard.press("Escape")
    expect(loc(".forecastGauge")).to_have_accessible_name(
        "Volatility Extreme 90 of 100. Higher means a closer call")
    expect(loc(".regionName")).to_have_text("Quick comparison")
    expect(loc(".matchupBar .actions > span")).to_have_count(0)
    expect(loc("main")).not_to_contain_text("Head-to-head")
    assert page.evaluate("""() => {
        const style = selector => getComputedStyle(document.querySelector(selector));
        const reason = style('.forecastReason'), body = style('.whatNext p');
        const lead = style('.forecastReason strong');
        return ['fontFamily','fontSize','lineHeight','fontWeight'].every(k => reason[k] === body[k]) &&
            lead.fontFamily === reason.fontFamily && lead.fontWeight === '700';
    }""")
    matchup_bar(page)
    page.goto(origin + "matchup.html?year=2011&a=West%20Virginia&b=Clemson&round=R64")
    expect(loc(".forecastWinner")).to_contain_text("West Virginia")
    assert loc(".diag .blockhead").bounding_box()["height"] < 77
    matchup_bar(page)
    if loc(".extraTools").is_visible():
        loc(".extraTools").press("Enter")
    loc('[data-act="editSetup"]:visible').press("Enter")
    expect(loc(".chosen .school")).to_have_text(["West Virginia", "Clemson"], ignore_case=True)
    expect(loc(".compare")).to_be_enabled()
    page.emulate_media(color_scheme="light")


def upset_paths(page, origin):
    """At most one cue. Opening it must not change the forecast or the bracket."""
    loc = page.locator
    cue = loc('[data-act="upset"]')
    base = origin + "matchup.html?round=R64&year="
    page.goto(base + "2023&a=Purdue&b=Fairleigh%20Dickinson")
    expect(cue).to_have_count(1)
    expect(loc(".forecastReason .upsetCue")).to_have_accessible_name(
        "Upset watch for Fairleigh Dickinson")
    expect(loc(".forecastWinner")).to_contain_text("Purdue")
    expect(loc(".forecastPct b")).to_have_text("95.2%")
    expect(loc(".forecastReason")).to_contain_text("résumé (145.0 MI)")
    expect(loc(".forecastGauge b")).to_have_text("Stable", ignore_case=True)
    expect(loc(".diagrow")).to_have_count(5)
    expect(loc("dialog")).not_to_be_visible()
    before = (page.url, loc(".board").inner_text(), loc("#titlePath").inner_text())
    if page.viewport_size["width"] <= 960:
        assert cue.bounding_box()["height"] >= 44
        cue.tap()
    else:
        cue.press("Enter")
    expect(loc("dialog #title")).to_have_text("How Fairleigh Dickinson could beat Purdue")
    expect(loc(".upsetPick strong")).to_have_text("MI picks Purdue")
    expect(loc(".upsetPick span")).to_have_text("95.2% chance to win")
    expect(loc("dialog summary")).to_have_text("See the numbers")  # Both pressure rules, one explanation.
    expect(loc("dialog details > div")).to_be_hidden()
    loc("dialog summary").press("Enter")
    for fact in ("42.6", "32.6%", "16.6%", "Upset watch starts at 20"):
        expect(loc("dialog details")).to_contain_text(fact)
    check_width(page)
    page.keyboard.press("Escape")
    expect(cue).to_be_focused()
    assert before == (page.url, loc(".board").inner_text(), loc("#titlePath").inner_text())
    check_width(page)
    # Flip one result. FDU's pressure advantage over Purdue disappears vs. FAU.
    expect(loc(".alt")).to_contain_text("FAU would have the edge in forcing turnovers")
    loc('[data-act="try"]').click()
    loc('[data-act="apply"]').click()
    loc(".routeLine").filter(has_text="FAU").click()
    expect(loc(".forecastWinner")).to_contain_text("FAU")
    expect(cue).to_have_count(0)
    loc('[data-act="undo"]').click()
    expect(cue).to_contain_text("Upset watch")
    assert before == (page.url, loc(".board").inner_text(), loc("#titlePath").inner_text())

    page.goto(base + "2022&a=Saint%20Peter%27s&b=Kentucky")
    expect(cue).to_have_count(1)
    expect(loc(".diagfoot .upsetCue")).to_have_text("How Saint Peter's could win")
    cue.press("Enter")
    expect(loc(".upsetStory")).to_contain_text("Kentucky the edge in scoring inside")
    loc("dialog summary").press("Enter")
    expect(loc("dialog details")).to_contain_text("28.6")
    check_width(page)
    loc("dialog .sheetFoot button").click()
    expect(cue).to_be_focused()
    page.goto(base + "2012&a=Lehigh&b=Duke")
    cue.press("Enter")
    expect(loc("#title")).to_have_text("How Lehigh could beat Duke")
    expect(loc(".upsetStory h3")).to_have_text("Force Duke into turnovers")
    expect(loc(".upsetPick span")).to_have_text("83.5% chance to win")
    for fact in ("3.4 extra scoring chances", "0.8 for Duke"):
        expect(loc(".upsetStory")).to_contain_text(fact)
    loc("dialog summary").press("Enter")
    for fact in ("16th of 64", "40th", "45.1", "20.6%", "18.3%"):
        expect(loc("dialog details")).to_contain_text(fact)
    check_width(page)
    page.keyboard.press("Escape")

    page.goto(base + "2024&a=Kansas&b=Samford")
    cue.press("Enter")
    expect(loc("dialog summary")).to_have_text(["Force Kansas into turnovers", "See the numbers"])
    for item in loc("dialog summary").all():
        item.press("Enter")
    for fact in ("39.3%", "21.1%", "133.9", "44.8"):
        expect(loc("dialog")).to_contain_text(fact)
    check_width(page)
    page.keyboard.press("Escape")

    page.goto(base + "2023&a=FAU&b=Memphis")
    expect(cue).to_have_text("MI picks the upset")
    cue.press("Enter")
    expect(loc("#title")).to_have_text("Where FAU has an edge")
    expect(loc(".upsetPick span")).to_have_text("54.6% chance to win")
    expect(loc("dialog summary")).to_have_text("See the numbers")
    check_width(page)
    page.keyboard.press("Escape")
    page.goto(base + "2023&a=Arizona&b=Princeton")
    expect(loc(".forecastWinner")).to_contain_text("Arizona")
    expect(cue).to_have_count(0)
    check_width(page)


def equal_seeds(page, origin):
    loc = page.locator
    base = origin + "matchup.html?year="
    for game, stage, keys in (
        ("2012&round=F4&a=Kansas&b=Ohio%20State", "Final Four", 2),
        ("2024&round=Champ&a=UConn&b=Purdue", "Championship", 1),
        ("2021&round=Champ&a=Baylor&b=Gonzaga", "Championship", 0),
    ):
        page.goto(base + game)
        expect(loc(".forecastReason")).to_contain_text("Both teams are No.")
        expect(loc(".upsetCue")).to_have_count(1)
        expect(loc(".upsetCue")).to_have_text("Keys to the matchup")
        expect(loc(".forecastReason .upsetCue")).to_have_count(int(keys > 0))
        loc(".upsetCue").press("Enter")
        expect(loc("dialog .eyebrow")).to_contain_text(stage, ignore_case=True)
        expect(loc("dialog .equalSide")).to_have_count(2)
        expect(loc(".upsetPick span")).to_contain_text(loc(".forecastPct b").inner_text())
        expect(loc("dialog summary")).to_have_text("See the numbers")
        loc("dialog summary").press("Enter")
        if keys == 2:
            for fact in ("95.6", "80.3"):
                expect(loc("dialog details")).to_contain_text(fact)
        text = loc("dialog").inner_text().lower()
        assert all(word not in text for word in ("upset", "underdog", "favorite", "style edge", "diagnostic", "key path"))
        check_width(page)
        page.keyboard.press("Escape")
        expect(loc(".upsetCue")).to_be_focused()
        check_width(page)
    loc(".scorecardTool").click()
    loc(".scSections button").nth(1).click()
    expect(loc("#scBody")).to_contain_text("same identity measure")
    loc(".scSections button").nth(3).click()
    expect(loc(".upsetCue")).to_have_text("Keys to the matchup")
    check_width(page)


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
        if tool == "share":
            expect(page.locator(".sharePreview b").first).to_contain_text("Tilt")
        if tool == "guide":
            page.locator("summary").filter(has_text="Tilt and the final pick").click()
            expect(page.locator("dialog .rules:visible")).to_contain_text("Narrow Tilt")
        expect(page.locator("dialog")).to_be_visible()
        if tool == "math":
            for tab in range(5):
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
        expect(cards.locator(".gameCardHeader").filter(has_text="Tilt")).to_have_count(32 >> index)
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
    state = page.url.partition("#")[2]
    action(page, "scorecard")
    expect(page.locator(".scScenario")).to_contain_text("You picked")
    page.locator(".scActions [data-act=returnMatch]").tap()
    expect(page.locator(".status")).to_contain_text("You picked")
    assert page.url.partition("#")[2] == state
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
    expect(page.locator(".savedRow")).to_contain_text("Scenario champion")
    expect(page.locator(".savedRow")).to_contain_text("MI pick · Duke")
    expect(page.locator(".savedRow")).to_contain_text("Tilt")
    expect(page.locator(".savedPick")).to_have_text("Your pick · Siena")
    check_width(page)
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
    expect(page.locator("#rankings")).to_be_hidden()
    click("more")
    click("showLeaders")
    expect(page.locator(".fold")).to_have_attribute("aria-expanded", "true")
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
    scorecard(page)
    click("scorecard")
    expect(page.locator(".scTitle")).to_contain_text("Sandbox · Sweet 16")
    page.reload()
    expect(page.locator(".scTitle")).to_contain_text("Sandbox · Sweet 16")
    check_width(page)


def run(browser, origin, width, height):
    touch = width <= 960
    context = browser.new_context(viewport={"width": width, "height": height}, has_touch=touch,
                                  is_mobile=touch, service_workers="block", reduced_motion="reduce")
    page = context.new_page()
    page.emulate_media(color_scheme="light")
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    try:
        page.goto(origin)
        quick_guide(page, origin)
        page.evaluate("localStorage.clear(); sessionStorage.clear()")
        forecast(page, origin)
        if width in (390, 1440):
            scorecard_links(page, origin)
        # Following a different opponent adds a log entry. Test clean links first.
        upset_paths(page, origin)
        equal_seeds(page, origin)
        team_search(page, origin)
        round_picker(page, origin)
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
    with serve() as origin, sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            for size in [(1440, 900), (844, 390), (768, 1024), (320, 568), (390, 844), (430, 932)]:
                run(chromium, origin, *size)
        finally:
            chromium.close()

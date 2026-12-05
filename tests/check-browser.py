"""Use local Chromium/Edge to test deployment under a GitHub Pages-style path."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import tempfile
from threading import Thread
import sys

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
PREFIX = "/gtnh-atlas/"


class PagesHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path.startswith(PREFIX):
            path = "/" + path[len(PREFIX):]
        return super().translate_path(path)

    def log_message(self, fmt, *args):
        pass


def main(executable, capture_path):
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(PagesHandler, directory=ROOT / "docs")) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        address = f"http://127.0.0.1:{server.server_port}{PREFIX}"
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=executable, headless=True)
            page = browser.new_page(viewport={"width": 1400, "height": 850})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("response", lambda response: errors.append(response.url) if response.status >= 400 else None)
            page.goto(address)
            page.locator("#legend li").first.wait_for(timeout=45_000)
            page.wait_for_function("document.querySelector('#map-status').textContent === ''", timeout=45_000)
            assert page.locator("#seed").input_value() == "-558190010725359702"
            assert page.locator("[data-layer=village]").is_checked()
            page.locator("#layers-none").click()
            assert not page.locator("#layers input:checked").count()
            page.locator("#layers-all").click()
            assert page.locator("#layers input:checked").count() == 6
            assert page.locator("input[type=file]").count() == 1
            page.locator("#layers-none").click()
            page.locator("[data-layer=village] + span").click()
            assert page.locator("[data-layer=village]").is_checked()
            page.locator("[data-layer=stronghold] + span").click()
            page.locator("[data-layer=portal] + span").click()
            canvas = page.locator("#map").bounding_box()
            cx, cy = canvas["x"] + canvas["width"] / 2, canvas["y"] + canvas["height"] / 2
            page.mouse.move(cx - 1032 / 5, cy - 264 / 5)
            page.wait_for_function("document.querySelector('#hover').textContent.includes('Крепости')", timeout=20_000)
            page.mouse.click(cx - 1032 / 5, cy - 264 / 5)
            assert page.locator("#copy").is_enabled()
            page.locator("[data-layer=ore] + span").click()
            page.mouse.move(cx + 24 / 5, cy + 24 / 5)
            page.wait_for_function("document.querySelector('#hover').textContent.includes('прогноз')", timeout=20_000)
            page.mouse.click(cx + 24 / 5, cy + 24 / 5)
            page.locator("#vein-detail").wait_for(state="visible")
            assert page.locator("#vein-name").inner_text() == "Прогноз жилы · Garnet Tin"
            assert page.locator("#vein-height").inner_text() == "Слои Y 50–58"
            assert "Garnet Sand" in page.locator("#vein-minerals").inner_text()
            page.mouse.move(canvas["x"] - 3, canvas["y"] - 3)
            page.screenshot(path=capture_path)
            page.mouse.click(cx, cy)
            assert page.locator("#copy").is_enabled()
            page.mouse.move(cx, cy)
            page.mouse.down()
            page.mouse.move(cx + 120, cy + 40, steps=4)
            page.mouse.up()
            assert page.locator("#x").input_value() != "0"
            page.locator("#zoom-in").click()
            page.wait_for_function("location.hash.includes('scale=3.25')")
            page.locator("#seed").fill("42")
            page.locator("#x").fill("2135")
            page.locator("#z").fill("-8823")
            page.locator("#navigation button").click()
            page.wait_for_function("document.querySelector('#map-status').textContent === ''", timeout=45_000)
            page.locator("#radius").fill("1024")
            page.locator("#search-start").click()
            page.locator("#results button").filter(has_text="Hot Desert").wait_for(timeout=45_000)
            page.wait_for_function("document.querySelector('#cancel').disabled", timeout=45_000)
            result = page.locator("#results button").filter(has_text="Hot Desert")
            text = result.inner_text()
            result.click()
            assert page.locator("#copy").is_enabled()
            x, z = (int(value) for value in re.search(r"X (-?\d+) · Z (-?\d+)", text).groups())
            cx, cz = x >> 4, z >> 4
            with tempfile.TemporaryDirectory() as temp:
                region = Path(temp)
                data = bytearray(4096)
                offset = ((cz & 31) * 32 + (cx & 31)) * 4
                data[offset:offset + 4] = b"\0\0\x02\x01"
                (region / f"r.{cx >> 5}.{cz >> 5}.mca").write_bytes(data)
                page.locator("#regions").set_input_files(region)
                page.wait_for_function("document.querySelector('#region-status').textContent.includes('Регионов: 1')")
                page.locator("#search-start").click()
                page.wait_for_function("document.querySelector('#cancel').disabled", timeout=45_000)
                assert f"X {x} · Z {z} ·" not in page.locator("#results").inner_text()
            page.locator("#seed").fill("-558190010725359702")
            page.locator("#x").fill("0")
            page.locator("#z").fill("0")
            page.locator("#navigation button").click()
            page.locator("#ore-query").fill("Гранат и олово")
            page.locator("#ore-radius").fill("512")
            page.locator("#ore-start").click()
            target = page.locator("#ore-results button").filter(has_text="X 24 · Z 24")
            target.wait_for(timeout=20_000)
            page.wait_for_function("document.querySelector('#ore-cancel').disabled", timeout=20_000)
            assert page.locator("#ore-results button").count() <= 12
            target.click()
            assert page.locator("#x").input_value() == "24"
            assert page.locator("#z").input_value() == "24"
            assert page.locator("#vein-name").inner_text() == "Прогноз жилы · Garnet Tin"
            assert page.locator("#vein-height").inner_text() == "Слои Y 50–58"
            page.set_viewport_size({"width": 1400, "height": 1030})
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_function("document.querySelector('#map-status').textContent === ''", timeout=45_000)
            page.screenshot(path=capture_path)
            with tempfile.TemporaryDirectory() as temp:
                region = Path(temp)
                header = bytearray(4096)
                header[132:136] = b"\0\0\x02\x01"  # center X 24, Z 24 is chunk 1,1
                (region / "r.0.0.mca").write_bytes(header)
                page.locator("#regions").set_input_files(region)
                page.wait_for_function("document.querySelector('#region-status').textContent.includes('Регионов: 1')")
                page.locator("#ore-start").click()
                page.wait_for_function("document.querySelector('#ore-cancel').disabled", timeout=20_000)
                assert "X 24 · Z 24" not in page.locator("#ore-results").inner_text()
            page.set_viewport_size({"width": 390, "height": 800})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors, errors
            browser.close()
        server.shutdown()
    print("PASS: prefixed URLs, atlas, drag, zoom, seed-only structures, nearest-vein search and navigation, block search, Anvil header filter and mobile layout")


if __name__ == "__main__":
    main(*sys.argv[1:])

"""Regenerate the user-guide screenshots (<tool>/kilavuz/img) with fictional names.

Needs Python Playwright with Chromium: pip install playwright && playwright install chromium
Run: python scripts/guide_screenshots.py            # every guide
     python scripts/guide_screenshots.py ah-eh      # Ah-Eh Sayacı only
     python scripts/guide_screenshots.py kelime     # Kelime Ustası only
"""
import pathlib
import sys
from playwright.sync_api import sync_playwright

TOOLS = pathlib.Path(__file__).resolve().parent.parent

# Same layout as the club's agenda template when its text is copied out of Word (table cells tab-separated).
AGENDA = """Anadolu Toastmasters Kulübü
Toplantı No: 302
24/11/2026; 19:30-21:00
ÇEVRİM İÇİ AJANDASI
19:35 ROLLERİN TANITIMI
Toplantı Ustası: ........ Selin Yıldız
Dilbilgisi Ustası: ........ Deniz Arslan
Kelime Ustası: ........ Mert Aydın
Ah-Eh Sayıcı: ........ Ece Kaya
Zaman Tutucu: ........ Burak Demir
19:47 HAZIRLIKLI KONUŞMALAR OTURUMU
No\tKonuşmacı\tPatika-Konuşma Bilgileri\tSüre
1\tZeynep Çelik\tEtkili Sunum/Seviye 1/1/İlk Adım\t4-6 dk
2\tCan Öztürk\tLiderlik Gelişimi/Seviye 2/1/Ekip Olmak\t5-7 dk
20:20 DOĞAÇLAMA KONUŞMALAR OTURUMU
20:35 DEĞERLENDİRME OTURUMU
No\tDeğerlendirici\tSüre
1. değerlendirici\tAyşe Koç\t2-3 dakika
2. değerlendirici\tEmre Şahin\t2-3 dakika
"""


def open_tool(browser, folder):
    root = TOOLS / folder
    out = root / "kilavuz" / "img"
    out.mkdir(parents=True, exist_ok=True)
    page = browser.new_page(viewport={"width": 1240, "height": 860}, device_scale_factor=2, color_scheme="light",
                            locale="tr-TR", timezone_id="Europe/Istanbul")
    page.goto((root / "index.html").as_uri())
    page.evaluate("localStorage.clear()")
    page.reload()
    page.evaluate("state.date = '2026-11-24'; save(); syncHeader();")

    def shot(target, name):
        target.screenshot(path=str(out / f"{name}.png"))
        print("saved", folder, name)

    return page, out, shot


def import_agenda(page, shot, name):
    page.set_viewport_size({"width": 1240, "height": 1500})
    page.click("#importBtn")
    page.fill("#importText", AGENDA)
    page.click("#parseBtn")
    page.wait_for_timeout(200)
    shot(page.locator("#importDialog"), name)
    page.click("#importConfirm")
    page.set_viewport_size({"width": 1240, "height": 860})


def set_counts(page, counts, current):
    page.evaluate("""([counts, current]) => {
      for (const s of state.speakers) s.count = counts[s.name] ?? 0;
      state.history = [];
      state.currentId = state.speakers.find(s => s.name === current).id;
      state.lastCategory = 'prepared';
      save(); syncHeader(); render(); setStatus('');
    }""", [counts, current])
    page.evaluate("window.scrollTo(0, 0)")


def ah_eh(browser):
    counts = {"Deniz Arslan": 2, "Selin Yıldız": 5, "Burak Demir": 0, "Ece Kaya": 1, "Mert Aydın": 3,
              "Zeynep Çelik": 4, "Can Öztürk": 7, "Ayşe Koç": 0, "Emre Şahin": 2, "Lale Güneş": 1, "Kerem Polat": 6}
    page, out, shot = open_tool(browser, "ah-eh-sayaci")

    # Agenda import with preview.
    import_agenda(page, shot, "01-ajanda")

    # Adding a guest by hand.
    page.select_option("#newCategory", "guest")
    page.fill("#newName", "Lale Güneş")
    page.click("#addForm button[type=submit]")

    # Impromptu quick pick.
    page.select_option("#newCategory", "impromptu")
    page.wait_for_timeout(100)
    page.click("#quickChips button:has-text('Mert Aydın')")
    page.fill("#newName", "Kerem Polat")
    page.click("#addForm button[type=submit]")
    page.fill("#newName", "")
    page.locator("#newName").blur()
    shot(page.locator("section.panel"), "02-dogaclama")

    # Mid-meeting board and card close-up.
    set_counts(page, counts, "Zeynep Çelik")
    shot(page, "03-toplanti")
    shot(page.locator("#board .card.current"), "05-kart")

    # Name search.
    page.click("#currentSearch")
    page.fill("#currentSearch", "ay")
    page.wait_for_timeout(150)
    box = page.locator("#nowPanel").bounding_box()
    page.screenshot(path=str(out / "04-arama.png"),
                    clip={"x": box["x"] - 8, "y": box["y"] - 8, "width": box["width"] + 16, "height": 330})
    print("saved ah-eh-sayaci 04-arama")
    page.keyboard.press("Escape")

    # Report.
    page.set_viewport_size({"width": 1240, "height": 1500})
    page.click("#reportBtn")
    page.wait_for_timeout(200)
    shot(page.locator("#reportDialog"), "06-rapor")

    page.evaluate("localStorage.clear()")
    page.close()


def kelime(browser):
    counts = {"Selin Yıldız": 2, "Deniz Arslan": 1, "Ece Kaya": 0, "Burak Demir": 0, "Zeynep Çelik": 3,
              "Can Öztürk": 1, "Ayşe Koç": 0, "Emre Şahin": 2, "Lale Güneş": 0, "Kerem Polat": 1}
    page, out, shot = open_tool(browser, "kelime-ustasi")

    # Word of the day.
    page.fill("#wordText", "tevazu")
    page.select_option("#wordKind", "isim")
    page.fill("#wordMeaning", "Alçak gönüllülük; kendini olduğundan büyük göstermeme")
    page.fill("#wordExample", "Ödülünü alırken büyük bir tevazu ile ekibine teşekkür etti.")
    page.locator("#wordExample").blur()
    shot(page.locator("section.panel").first, "01-kelime")

    # Agenda import with preview (the word master's own line is skipped).
    import_agenda(page, shot, "02-ajanda")

    # Full-screen word card.
    page.click("#showWordBtn")
    page.wait_for_timeout(200)
    shot(page.locator("#wordDialog"), "03-goster")
    page.keyboard.press("Escape")

    # A guest and two impromptu speakers, then the mid-meeting board.
    page.select_option("#newCategory", "guest")
    page.fill("#newName", "Lale Güneş")
    page.click("#addForm button[type=submit]")
    page.select_option("#newCategory", "impromptu")
    page.fill("#newName", "Kerem Polat")
    page.click("#addForm button[type=submit]")
    page.locator("#newName").blur()
    set_counts(page, counts, "Zeynep Çelik")
    page.evaluate("document.querySelector('#nowPanel').scrollIntoView({block: 'start'})")
    page.evaluate("window.scrollBy(0, -12)")
    shot(page, "04-toplanti")

    # Report.
    page.set_viewport_size({"width": 1240, "height": 1700})
    page.click("#reportBtn")
    page.wait_for_timeout(200)
    shot(page.locator("#reportDialog"), "05-rapor")

    page.evaluate("localStorage.clear()")
    page.close()


GUIDES = {"ah-eh": ah_eh, "kelime": kelime}

if __name__ == "__main__":
    wanted = sys.argv[1:] or list(GUIDES)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name in wanted:
            GUIDES[name](browser)
        browser.close()

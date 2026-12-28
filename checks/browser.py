from playwright.sync_api import sync_playwright
import re
with sync_playwright() as pw:
 b=pw.chromium.launch()
 errors=[]
 def login(n,width):
  p=b.new_page(viewport={'width':width,'height':850})
  p.set_default_timeout(20000)
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto("http://127.0.0.1:3430/")
  p.fill('[name=name]',n)
  p.fill('[name=email]',n+'@example.org')
  for c in p.locator('input[type=checkbox]').all():c.check()
  p.click('form button')
  pin=re.search(r'code: (\d+)',p.locator('.badge').inner_text()).group(1)
  p.fill('[name=pin]',pin)
  p.click('form button')
  p.locator('[data-v=Circles]').first.click()
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  return p
 h=login("Host",1280)
 h.locator('[data-a=create]').first.click()
 h.fill('dialog [name=name]','Campus')
 h.fill('dialog [name=pickup]','East Gate')
 h.click('dialog form button')
 h.wait_for_selector('dialog',state='hidden')
 m=login("Buyer",390)
 m.click('[data-a=join]')
 m.locator('[data-v=Chat]').first.click()
 assert 'East Gate' in m.locator('.pickup-bot').inner_text()
 m.fill('[name=body]','Hello team')
 m.click('form[data-action=send] button')
 m.wait_for_selector('text=Hello team')
 h.locator('[data-v=Chat]').first.click()
 h.wait_for_selector('text=Hello team')
 assert not errors,errors
 print('PASS two sessions, desktop and mobile, OTP, manual join, bot, message delivery')
 b.close()

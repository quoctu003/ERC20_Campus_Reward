"""Build the six-page submission from checked-in, measured evidence.

Install report/requirements.txt first. No Word automation or network is needed.
"""
from pathlib import Path
from datetime import datetime, timezone, timedelta
from hashlib import sha256
from html import escape, unescape
import json
import re
import pymupdf as fitz
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon
from reportlab.graphics import renderPDF
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "report"
def read(name):
    return json.loads((ROOT / "results" / name).read_text(encoding="utf-8"))
tests, frontend, gas, dep = [read(n) for n in ["test-results.json", "frontend-tests.json", "gas-report.json", "deployment-verification.json"]]
ui, browser = frontend["unit"], frontend["browser"]
assert tests["stats"]["failures"] == 0 and tests["stats"]["passes"] == tests["stats"]["tests"] > 0
assert ui["failures"] == 0 and ui["exitCode"] == 0 and ui["passes"] == ui["tests"] > 0
assert browser["results"] and all(r["status"] == "passed" for r in browser["results"])
assert gas["network"] == dep["network"] == "ganache"
assert all(r["matchesCompiledRuntime"] for r in dep["runtimeChecks"])
for file, digest in dep["sourceSHA256"].items():
    assert sha256((ROOT / file).read_bytes()).hexdigest() == digest, f"Reverify changed source: {file}"

for normal, bold in [(Path("C:/Windows/Fonts/arial.ttf"), Path("C:/Windows/Fonts/arialbd.ttf")),
                     (Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))]:
    if normal.exists() and bold.exists():
        pdfmetrics.registerFont(TTFont("Campus", str(normal)))
        pdfmetrics.registerFont(TTFont("CampusBold", str(bold)))
        pdfmetrics.registerFontFamily("Campus", normal="Campus", bold="CampusBold", italic="Campus", boldItalic="CampusBold")
        break
else:
    raise RuntimeError("Install Arial or DejaVu Sans to preserve Vietnamese student names.")

GREEN = colors.HexColor("#183C34")
MUTED = colors.HexColor("#566A64")
PALE = colors.HexColor("#EFF5EF")
WIDTH = A4[0] - 96
styles = {
    "title": ParagraphStyle("title", fontName="CampusBold", fontSize=23, leading=28, textColor=GREEN, spaceAfter=15),
    "heading": ParagraphStyle("heading", fontName="CampusBold", fontSize=11.5, leading=16, textColor=GREEN, spaceBefore=9, spaceAfter=5),
    "body": ParagraphStyle("body", fontName="Campus", fontSize=9.5, leading=14, textColor=colors.HexColor("#243731"), spaceAfter=7),
    "small": ParagraphStyle("small", fontName="Campus", fontSize=8.3, leading=11.5, textColor=MUTED, spaceAfter=5),
    "cell": ParagraphStyle("cell", fontName="Campus", fontSize=8.3, leading=11.5, textColor=colors.HexColor("#243731")),
}
def stamp(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone(timedelta(hours=7))).strftime("%d %B %Y, %H:%M (UTC+7)")
def number(value):
    return f"{int(value):,}"
def crt(value):
    return f"{float(value):,.0f}"
N = tests["stats"]["passes"]
U = ui["passes"]
B = len(browser["results"])
opt = gas["optimization"]

# A shared content model keeps the editable document and PDF consistent.
pages = []
def page(title):
    blocks = []; pages.append((title, blocks)); return blocks
def p(blocks, text): blocks.append(("body", text))
def h(blocks, text): blocks.append(("heading", text))
def small(blocks, text): blocks.append(("small", text))
def table(blocks, headers, rows, widths): blocks.append(("table", (headers, rows, widths)))

b = page("Campus rewards,\nbuilt on ERC-20")
small(b, "DS441 · PROJECT 2 · TEAM 9 · TECHNICAL REPORT")
table(b, ["Team member", "Student ID"], [["Đỗ Quốc Tú", "30219034289"], ["Nguyễn Văn Phi", "30211427959"]], [0.63, 0.37])
h(b, "1. Purpose and scope")
p(b, "The campus reward program turns attendance and achievements into Campus Reward Tokens (CRT). An authorized university account issues points, students transfer them between wallets, and a store accepts them for listed rewards. The blockchain records balances, stock changes and payments so that each completed action can be traced to a transaction.")
p(b, "The implementation separates the currency from the catalog. CampusToken provides the ERC-20 ledger, a 1,000,000 CRT supply cap and emergency pause controls. RewardStore maintains item prices and quantities, collects approved CRT and records orders. Redemption transfers existing tokens to the store; it does not burn them or reduce total supply.")
h(b, "Assignment coverage")
table(b, ["Requirement", "Implementation and evidence"], [
    ["Solidity and local deployment", "Solidity 0.8.24; Hardhat deployment to Ganache; verified creation receipts and runtime bytecode."],
    ["Campus reward functions", "Role-restricted rewards; ERC-20 transfers; approve and redeem; capped supply and two pause controls."],
    ["Events and access control", "OpenZeppelin AccessControl; token, catalog, order, treasury and pause events."],
    ["Automated tests and reverts", f"{N} contract tests, {U} input-validation tests and {B} browser checks; detailed results in results/."],
    ["Web application", "English HTML/CSS/JS interface, ethers.js and MetaMask; overview, store, activity and administration."],
    ["Gas analysis and delivery", "Measured Ganache receipts, a controlled quantity-batching comparison, setup instructions and a 10-minute demo plan."]
], [0.31, 0.69])
h(b, "Implementation baseline")
p(b, "The project pins OpenZeppelin Contracts 5.0.2, ethers.js 6.14.0 and Hardhat 2.28.0. Solidity targets the Paris EVM with the optimizer enabled for 200 runs. The recorded deployment uses Ganache 7.7.3, chain ID 1337. Verification was run with Node.js " + tests["nodeVersion"] + ". Frontend dependencies are served locally, so the prepared demo has no CDN dependency.")
small(b, "Repository: https://github.com/quoctu003/ERC20_Campus_Reward")

b = page("Design and contract relationships")
h(b, "2. Architecture")
b.append(("diagram", None))
small(b, "Figure 1. The browser reads Ganache through JSON-RPC. Signed writes use MetaMask. RewardStore holds an immutable reference to CampusToken and collects tokens with SafeERC20.safeTransferFrom.")
table(b, ["Contract", "Responsibilities and stored state"], [
    ["CampusToken", "ERC-20 balances and allowances; capped supply; pause flag; AccessControl roles. REWARDER_ROLE issues rewards and PAUSER_ROLE controls token pause."],
    ["RewardStore", "Item mapping: name, price, stock, active. Sequential item and order IDs. STORE_MANAGER_ROLE manages catalog and treasury; PAUSER_ROLE controls store pause."],
    ["Both contracts", "DEFAULT_ADMIN_ROLE grants and revokes roles. The initial Ganache admin receives all initial roles; delegated roles remain independent."]
], [0.25, 0.75])
h(b, "A complete reward cycle")
p(b, "The administrator calls issueReward(student, amount, reason). The token validates the recipient, amount and reason, then mints within the cap. A student can use transfer(recipient, amount) directly. For a store purchase, the student first authorizes a spending allowance with approve(store, amount), then calls redeem(itemId, quantity). The store checks availability and stock, computes price × quantity, updates stock and transfers the payment. A failed payment reverts the whole transaction, including stock changes.")
p(b, "Token values use 18 decimal places: 10 CRT is stored as 10 × 10¹⁸ base units. The frontend uses ethers.parseUnits and BigInt for amounts instead of floating-point arithmetic. Product quantities are positive integers. The cap is enforced in the token's shared _update path, so the reward function cannot bypass it.")
h(b, "Events as the audit trail")
p(b, "RewardIssued adds the reason to the standard mint Transfer event. RewardRedeemed records the order ID, student, item, quantity and total price. Catalog events record listing, restocking, price and availability changes; TreasuryWithdrawal records revenue movement. Inherited role and pause events record administrative changes. Explicit approvals emit Approval; OpenZeppelin 5.0.2 does not emit another Approval when transferFrom consumes allowance.")

b = page("Security and user interaction")
h(b, "3. Controls enforced by the contracts")
p(b, "Authorization is checked in Solidity, independently of the website. A student cannot mint, change inventory, withdraw the treasury or assign themselves a role. The frontend disables unavailable controls to prevent mistakes, while direct contract tests prove that unauthorized calls revert. Constructor checks reject a zero administrator and an invalid token dependency.")
p(b, "RewardStore uses checks before effects and token interaction: it validates the item and quantity, reduces stock, and then collects payment. EVM atomicity restores the previous state if payment fails. SafeERC20 handles unsuccessful token calls, and ReentrancyGuard protects redemption and treasury withdrawal. These measures reduce specific risks; the test suite is not a substitute for an independent security audit.")
table(b, ["Pause control", "Precisely what it blocks"], [
    ["Token paused", "Minting, transfers and transferFrom. Redemption payment and treasury withdrawals therefore also fail. Approval and reads remain available."],
    ["Store paused", "Redemption only. Student transfers, catalog updates and treasury withdrawals remain possible if the token itself is active."]
], [0.25, 0.75])
h(b, "Transaction review and wallet changes")
p(b, "The interface shows the signing address, recipient or item, quantity and amount before requesting a signature. If allowance is insufficient, it asks for the exact current order total, waits for approval, and then requests redemption. Existing sufficient allowance is reused. Cancelling redemption after approval leaves the allowance in place; the student can revoke it from Overview.")
p(b, "Account and network changes clear cached permissions. Before each write, the app checks the active address and chain. It also rechecks price, stock, funds and pause state before redemption, including after approval. This prevents the second step from being sent for a newly selected wallet. Confirmed receipts show the actual gas used and transaction fee in test ETH.")
h(b, "Trust boundaries and remaining limitations")
p(b, "The university still decides whether an attendance claim is valid. There is no on-chain student registry or duplicate-reward identifier, so an authorized rewarder can issue points repeatedly to any nonzero address. Reward reasons are public on the chain; they should not contain sensitive student information. Physical collection, refunds and dispute handling remain outside the contracts.")
p(b, "A manager may change a price before a pending redemption executes. The interface detects changes before submission, but redeem does not accept a maximum total or deadline. A remaining or previously larger allowance may therefore permit a higher execution price. A future version should bind an order to a maximum payment and deadline. Administrative key compromise remains a risk; production operation would also need stronger governance, monitoring and independent review.")

b = page("Testing and deployment evidence")
h(b, "4. Reproducible validation")
p(b, f"The recorded run passed {N}/{N} Solidity tests on the isolated Hardhat test network, with no failures or skipped tests. These cover the main reward cycle, role delegation and revocation, catalog updates, treasury transfers, event arguments and accounting invariants. Separate Node tests passed {U}/{U} cases for exact amounts, addresses, quantities and purchase validation.")
table(b, ["Failure case", "Assertion checked"], [
    ["Unauthorized mint / role escalation", "AccessControl rejection; a student cannot grant their own authority."],
    ["Supply cap exceeded", "Mint reverts; total supply and the recipient balance are unchanged."],
    ["Insufficient funds / allowance", "Redemption reverts; stock, next order ID, balances and allowance roll back."],
    ["Unavailable or invalid item", "Zero quantity, missing item, hidden item and insufficient stock are rejected."],
    ["Paused operations", "Token and store pause semantics match the separate scopes described on page 3."]
], [0.35, 0.65])
p(b, f"An additional {B}/{B} integration checks passed in real headless Chromium. They exercised signing requests, transfers, redemption, inventory operations, treasury withdrawal, pause controls, rejected wallet requests, account changes after approval, wrong-chain handling and mobile layout. This run used a separate Hardhat chain and an injected EIP-1193 test wallet. It did not automate the MetaMask extension or its confirmation screens. Browser screenshots are labeled test-fixture evidence, not screenshots of the saved Ganache account balances.")
h(b, "Saved Ganache deployment")
small(b, f"Read-only verification: {stamp(dep['verifiedAt'])}; block {dep['verifiedBlock']}; chain ID {dep['chainId']}.")
small(b, "CampusToken: " + dep["tokenAddress"] + "<br/>RewardStore: " + dep["storeAddress"])
p(b, "The verifier matched both deployed runtimes to the compiled artifacts, accounting for immutable references, and checked constructor data, successful creation receipts, token metadata, the store's token address and six initial administrator role assignments. Source SHA-256 hashes and receipt hashes are preserved in deployment-verification.json.")
table(b, ["Observed state at the verified block", "Value"], [
    ["Total supply / store treasury", f"{crt(dep['totalSupplyCRT'])} CRT / {crt(dep['storeBalanceCRT'])} CRT"],
    ["Ganache A0 / A1 / A2 balances", " / ".join(crt(a["balanceCRT"]) for a in dep["accounts"]) + " CRT"],
    ["Notebook / token / store", f"{dep['items'][0]['stock']} units / {'paused' if dep['tokenPaused'] else 'active'} / {'paused' if dep['storePaused'] else 'open'}"]
], [0.63, 0.37])
small(b, "This is a historical snapshot, not a fresh-chain example. New demo transactions change it. Contract tests and browser checks use isolated chains; gas measurements use separate contracts on Ganache. None of those runs reset the saved demo contracts.")

b = page("Gas measurements and optimization")
h(b, "5. Measurement method")
p(b, "The gas script executes transactions and reads receipt.gasUsed after confirmation. The values below were collected on Ganache, not estimated by the interface. Measurements use separate contracts so the main demo configuration stays intact. Transaction hashes, measurement addresses and compiler settings are saved in results/gas-report.json.")
small(b, f"Collected {stamp(gas['collectedAt'])}. Solidity {gas['compiler']}; EVM {gas['evmVersion']}; optimizer {gas['optimizerRuns']} runs.")
measurements = gas["measurements"]
table(b, ["Operation", "Gas used", "Operation", "Gas used"], [[measurements[i]["operation"], number(measurements[i]["gasUsed"]), measurements[i+8]["operation"], number(measurements[i+8]["gasUsed"])] for i in range(8)], [0.35, 0.15, 0.35, 0.15])
h(b, "Optimization: redeem several units in one call")
p(b, "The redeem function accepts a quantity. Ordering two units of the same item in one transaction avoids a second transaction's base cost and repeated contract work. The comparison uses two independently deployed fixtures with identical initial student balances, allowances, prices and stock: 100 CRT, 100 CRT allowance, a 20 CRT unit price and 10 available units.")
table(b, ["Same final payment and stock", "Measured cost"], [
    ["One redeem(1, 2)", number(opt["batchGas"]) + " gas"],
    ["Two redeem(1, 1) calls", number(opt["separateGas"]) + " gas"],
    ["Saving", number(opt["savedGas"]) + f" gas ({opt['savedPercent']}%)"]
], [0.66, 0.34])
p(b, "Both paths leave the student with 60 CRT, the store with 40 CRT and eight units in stock. The calculation excludes deployment, issuance and allowance setup. The batch creates one order, whereas separate calls create two. This is a measured tradeoff for a multi-unit purchase, not a universal saving for every transaction.")
small(b, "The main single-item measurement consumes its exact allowance; the batching fixtures retain a nonzero allowance. Their different storage transitions explain why the first redemption costs differ. Gas also changes with inputs and storage state. A fee is gas used × effective gas price, paid in Ganache test ETH, not CRT.")

b = page("Setup, live demonstration and references")
h(b, "6. Prepare once, reopen the same workspace")
p(b, "Install the pinned dependencies with npm ci and compile with npm run compile. In Ganache Desktop, create and save Team9_CampusReward, using RPC http://127.0.0.1:7545 and chain ID 1337. Run npm run deploy:ganache once for a new chain, then npm run verify:ganache. Deployment creates four sample products and writes the addresses and ABIs used by the frontend.")
p(b, "Add the matching local network to MetaMask and import Ganache accounts A0, A1 and A2. Confirm their public addresses, then run npm start and open http://127.0.0.1:5500. Connect the selected account to the site. A wallet name does not grant a role; the deployed contracts determine permissions. Full first-run steps and troubleshooting are in README.md.")
p(b, "At the end of a session, wait for pending transactions, stop the website with Ctrl+C and close Ganache normally. Next time, reopen the same saved workspace, unlock the same MetaMask browser profile, run npm run verify:ganache and npm start. Imported accounts persist in that profile; private keys do not need to be entered on each restart. Reinstalling or resetting the wallet, changing profiles, or replacing the Ganache accounts changes this assumption. Redeploy only when deliberately creating a new deployment.")
h(b, "A ten-minute presentation")
table(b, ["Time", "Demonstration"], [
    ["0:00–2:00", "Introduce the problem, two-contract diagram, cap, roles and current deployment addresses."],
    ["2:00–4:00", "As A0, issue 200 CRT to A1 for attendance; inspect RewardIssued and the new balance."],
    ["4:00–6:00", "As A1, transfer 20 CRT to A2, then approve and redeem one Notebook; inspect stock and receipt."],
    ["6:00–8:00", "Show student/admin permissions; pause and resume; explain at least three tested revert cases."],
    ["8:00–10:00", "Present saved test and gas evidence, the measured optimization and the remaining trust assumptions."]
], [0.19, 0.81])
p(b, "Use starting balances recorded before the presentation. The example adds to saved state: after issuance, transfer and a 10 CRT Notebook, A1 gains 170 CRT, A2 gains 20 CRT and the treasury gains 10 CRT. Total supply grows by 200 CRT and Notebook stock falls by one. These are changes from the starting state, not claims that all accounts begin at zero.")
h(b, "References and evidence")
small(b, 'Ethereum, <a href="https://eips.ethereum.org/EIPS/eip-20" color="#183C34">ERC-20: Token Standard</a> — standard balances, transfers and allowance interface.<br/>OpenZeppelin, <a href="https://github.com/OpenZeppelin/openzeppelin-contracts/tree/v5.0.2/contracts" color="#183C34">Contracts v5.0.2</a> — the pinned source used for ERC-20 extensions, access control and transfer safety.<br/>ethers.js, <a href="https://docs.ethers.org/v6/" color="#183C34">v6 documentation</a> — providers, contracts, exact unit conversion and receipts. The project pins 6.14.0.<br/>Project evidence: results/test-results.json, frontend-tests.json, gas-report.json and deployment-verification.json. Reproduction commands: README.md. References checked 29 November 2026.')

def diagram():
    d = Drawing(WIDTH, 163)
    def box(x, y, w, title, lines):
        d.add(Rect(x, y, w, 65, rx=7, ry=7, fillColor=PALE, strokeColor=colors.HexColor("#AEC5B6")))
        d.add(String(x+12, y+46, title, fontName="CampusBold", fontSize=10, fillColor=GREEN))
        for i, line in enumerate(lines): d.add(String(x+12, y+30-i*13, line, fontName="Campus", fontSize=8.5, fillColor=MUTED))
    def arrow(x1, y1, x2, y2):
        d.add(Line(x1,y1,x2,y2,strokeColor=GREEN,strokeWidth=1.2))
        if y1 == y2: points=[x2,y2,x2-6,y2+3,x2-6,y2-3]
        else: points=[x2,y2,x2-3,y2+6,x2+3,y2+6]
        d.add(Polygon(points,fillColor=GREEN,strokeColor=GREEN))
    box(0, 98, 218, "Browser + ethers.js", ["Read state and events via RPC", "MetaMask signs account transactions"])
    box(WIDTH-218, 98, 218, "Ganache local blockchain", ["University admin / store manager", "Student wallets A1 and A2"])
    arrow(220,130,WIDTH-222,130)
    box(0, 0, 218, "CampusToken", ["ERC20 + Capped + Pausable", "AccessControl; balances and allowances"])
    box(WIDTH-218, 0, 218, "RewardStore", ["Catalog + orders + treasury", "AccessControl; Pausable; ReentrancyGuard"])
    arrow(109,96,109,68); arrow(WIDTH-109,96,WIDTH-109,68)
    # Payment interaction points from the store back to the token.
    d.add(Line(WIDTH-220,32,221,32,strokeColor=GREEN,strokeWidth=1.2))
    d.add(Polygon([221,32,227,35,227,29],fillColor=GREEN,strokeColor=GREEN))
    d.add(String(WIDTH/2,47,"collect CRT",fontName="Campus",fontSize=7,fillColor=MUTED,textAnchor="middle"))
    return d

def pdf_table(data):
    headers, rows, widths = data
    values = [[Paragraph("<b>"+escape(v)+"</b>", styles["cell"]) for v in headers]] + [[Paragraph(escape(str(v)),styles["cell"]) for v in row] for row in rows]
    t = Table(values, colWidths=[w*WIDTH for w in widths], hAlign="LEFT", repeatRows=1)
    t.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),PALE),("VALIGN",(0,0),(-1,-1),"TOP"),("TOPPADDING",(0,0),(-1,-1),6),("BOTTOMPADDING",(0,0),(-1,-1),6),("LEFTPADDING",(0,0),(-1,-1),9),("RIGHTPADDING",(0,0),(-1,-1),9),("LINEBELOW",(0,0),(-1,-1),0.4,colors.HexColor("#DDE6DF"))]))
    return t

def footer(canvas, doc):
    canvas.saveState(); canvas.setStrokeColor(colors.HexColor("#CBD8D0")); canvas.line(48,42,A4[0]-48,42)
    canvas.setFont("Campus",8); canvas.setFillColor(MUTED)
    canvas.drawString(48,29,"TEAM 9  /  ERC-20 CAMPUS TOKEN AND REWARD PROGRAM")
    canvas.drawRightString(A4[0]-48,29,f"{doc.page} / 6"); canvas.restoreState()

OUT.mkdir(exist_ok=True)
story = []
for index, (title, blocks) in enumerate(pages):
    if index: story.append(PageBreak())
    story.append(Paragraph(escape(title).replace("\n","<br/>"), styles["title"]))
    for kind, content in blocks:
        if kind == "table": story.extend([pdf_table(content), Spacer(1,7)])
        elif kind == "diagram": story.extend([diagram(), Spacer(1,5)])
        else: story.append(Paragraph(content, styles[kind]))
temp_pdf = OUT / "Team9_ERC20_Report.build.pdf"
SimpleDocTemplate(str(temp_pdf),pagesize=A4,rightMargin=48,leftMargin=48,topMargin=42,bottomMargin=53,title="Team 9 — ERC-20 Campus Token and Reward Program",author="Đỗ Quốc Tú; Nguyễn Văn Phi").build(story,onFirstPage=footer,onLaterPages=footer)
with fitz.open(temp_pdf) as document:
    assert len(document) == 6, f"Report must be six pages, got {len(document)}; adjust layout before publishing."
    previews = OUT / "previews"; previews.mkdir(exist_ok=True)
    for i, sheet in enumerate(document):
        assert sheet.get_text().strip(), f"Empty page {i+1}"
        sheet.get_pixmap(matrix=fitz.Matrix(1.1,1.1)).save(str(previews/f"page-{i+1}.png"))
temp_pdf.replace(OUT / "Team9_ERC20_Report.pdf")

assets = ROOT / ".local-validation" / "report"; assets.mkdir(parents=True, exist_ok=True)
renderPDF.drawToFile(diagram(), str(assets / "contract-diagram.pdf"))
with fitz.open(assets / "contract-diagram.pdf") as doc:
    doc[0].get_pixmap(matrix=fitz.Matrix(2,2)).save(str(assets/"contract-diagram.png"))
document = Document()
section = document.sections[0]
section.page_width = Inches(8.2677); section.page_height = Inches(11.6929)
section.top_margin = Inches(.58); section.bottom_margin = Inches(.65)
section.left_margin = section.right_margin = Inches(.67)
section.header_distance = section.footer_distance = Inches(.3)
normal = document.styles["Normal"]
normal.font.name = "Arial"; normal.font.size = Pt(9.5)
normal.paragraph_format.space_after = Pt(6); normal.paragraph_format.line_spacing = 1.08
for name in ["Title", "Heading 1", "Heading 2"]:
    document.styles[name].font.name = "Arial"
    document.styles[name].font.color.rgb = RGBColor.from_string("183C34")
document.styles["Title"].font.size = Pt(22)
document.styles["Heading 2"].font.size = Pt(11)
document.styles["Heading 2"].paragraph_format.space_before = Pt(8)
document.styles["Heading 2"].paragraph_format.space_after = Pt(4)
def plain(text):
    # Keep reference URLs visible in the editable version as well.
    text = re.sub(r'<a href="([^"]+)"[^>]*>(.*?)</a>',r'\2 (\1)',text)
    return unescape(re.sub(r"<[^>]+>", "", text.replace("<br/>","\n")))
for index, (title, blocks) in enumerate(pages):
    if index: document.add_page_break()
    document.add_paragraph(title, "Title")
    for kind, content in blocks:
        if kind == "diagram": document.add_picture(str(assets/"contract-diagram.png"),width=Inches(6.8))
        elif kind == "table":
            headers, rows, widths = content
            t = document.add_table(rows=1, cols=len(headers)); t.style = "Light Shading Accent 1"
            for cell, text in zip(t.rows[0].cells,headers): cell.text = text
            for row in rows:
                for cell, text in zip(t.add_row().cells,row): cell.text = str(text)
            for row in t.rows:
                for cell in row.cells:
                    for para in cell.paragraphs:
                        para.paragraph_format.space_after=Pt(3);para.paragraph_format.space_before=Pt(3)
                        for run in para.runs: run.font.size=Pt(8)
            for row in t.rows:
                properties=row._tr.get_or_add_trPr(); properties.append(OxmlElement("w:cantSplit"))
        else:
            para=document.add_paragraph(plain(content),"Heading 2" if kind=="heading" else "Normal")
            if kind=="small":
                for run in para.runs:run.font.size=Pt(8)
footer_p = section.footer.paragraphs[0]
footer_p.text = "TEAM 9 · ERC-20 CAMPUS REWARDS  |  "
field=OxmlElement("w:fldSimple");field.set(qn("w:instr"),"PAGE");footer_p._p.append(field)
for run in footer_p.runs:run.font.size=Pt(8)
document.core_properties.title="ERC-20 Campus Token and Reward Program"
document.core_properties.author="Đỗ Quốc Tú; Nguyễn Văn Phi"
temp_docx=OUT/"Team9_ERC20_Report.build.docx"
document.save(temp_docx)
temp_docx.replace(OUT/"Team9_ERC20_Report.docx")
print(f"Built 6-page PDF and editable Word report from {N} contract tests, {U} UI tests and {B} browser checks.")

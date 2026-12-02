"""Regenerate the dependency-free SVG collection."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INK = "#32263a"
CREAM = "#fff1cc"

def path(d, fill, stroke=INK, width=2):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"/>'

def circle(x, y, r, fill):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"/>'

def kite():
    ribbon = path("M52 78 Q69 88 57 94 Q48 99 42 91", "none")
    bows = path("M46 85 L60 87 L54 80 Z M39 89 L46 92 L39 96 Z", "#ec704d")
    sail = path("M50 7 Q70 24 92 40 Q70 60 52 83 Q30 60 8 40 Q29 25 50 7Z", "#ffb544")
    panels = path("M50 10 L50 37 Q30 33 12 40 Z", "#dc5148","none")
    panels += path("M89 40 Q73 51 55 77 L67 42Z", "#308b84","none")
    seams = path("M11 40 Q50 26 89 40 M50 9 L51 33 M52 60 L52 79","none",INK,1.4)
    return ribbon + bows + sail + panels + seams

def fish():
    tail = path("M24 46 Q15 35 5 32 L9 50 L5 68 Q17 65 26 55Z","#ec784b")
    fins = path("M34 37 Q41 13 64 20 L59 34Z M39 65 L58 80 L65 65Z","#f7b447")
    body = path("M17 50 Q37 11 72 30 Q84 35 95 50 Q73 83 44 71 Q27 66 17 50Z","#f5c564")
    band = path("M22 50 Q42 21 65 29 Q40 31 27 51 Q43 71 66 70 Q42 78 22 50Z","#176e70")
    lines = ''.join(path(f"M{x} {y} l5 -6 m-2 11 l6 -6","none",INK,1.4) for x,y in [(33,49),(40,44),(40,57)])
    return fins + tail + body + band + lines

def projector():
    reels = ""
    for x,y,r in [(33,28,16),(64,23,19)]:
        reels += circle(x,y,r,INK)+circle(x,y,r-2,"#ea825b")
        for dx,dy in [(0,-8),(-7,4),(7,4)]:
            reels += circle(x+dx,y+dy,4,INK)
        reels += circle(x,y,2,CREAM)
    lens = path("M76 51 L92 44 V71 L76 65Z","#e8ae4f")
    feet = path("M32 72 L26 86 H36 L42 72 M61 73 L68 86 H77 L70 72","#585579")
    shell = path("M19 44 L28 36 H72 L80 43 V69 L72 77 H27 L19 70Z","#47968c")
    stripe = path("M24 66 H72 M28 70 H47","none","#194f55",2)
    return feet + reels + lens + shell + stripe

BOTS = {"patang": (kite,46,47), "lehar": (fish,65,49), "interval": (projector,50,53)}
STATES = ("idle","thinking","working","waiting","blocked","done")

def eyes(state,x,y):
    pieces = []
    for i,offset in enumerate((-8,8)):
        cx = x+offset
        if state == "done":
            pieces.append(path(f"M{cx-4} {y+1} q4 -8 8 0","none",INK,3))
        elif state == "blocked":
            pieces.append(path(f"M{cx-3} {y-3} l6 6 m-6 0 l6 -6","none",INK,2.8))
        elif state == "waiting":
            pieces.append(path(f"M{cx-4} {y} h8","none",INK,3))
        else:
            pieces.append(circle(cx,y,6,INK)+circle(cx,y,4.8,CREAM))
            dx,dy = {"idle":(0,0),"thinking":(2,-2),"working":(0,2)}[state]
            pieces.append(circle(cx+dx,y+dy,2.6,INK))
            if state == "thinking" and i:
                pieces.append(path(f"M{cx-3} {y-9} l5 -2","none",INK,2))
    return ''.join(pieces)

if __name__ == "__main__":
    for name,(draw,x,y) in BOTS.items():
        folder = ROOT/"svg"/name
        folder.mkdir(parents=True,exist_ok=True)
        for state in STATES:
            svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" data-state="{state}">'
                   f'<title>{name.title()} · {state}</title><g class="body">{draw()}</g>'
                   f'<g class="eyes">{eyes(state,x,y)}</g></svg>\n')
            (folder/f"{state}.svg").write_text(svg)

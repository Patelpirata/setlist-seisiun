"""Make test/songs.json: thirty songs for the tests, with invented titles and the invented words from demo/."""
import itertools, json, pathlib, re
T = ["Anchors for Breakfast", "Barnacle Alley", "Blue Kettle Bend", "Borrowed Umbrella", "Carrot Ferry", "Damp Boots", "Dancing Nettle Gate", "Down by the Spanner Drawer", "Early Bus Waltz", "Farthing Wells", "Fintan’s Ladder", "Greengages", "Home on the Tram", "I Know My Lamp", "Locked Lighthouse", "Lowtide Wagon", "Mossy Milestone", "My Biscuit", "Rocky Ride to Dunmere", "Shed and Oar", "Sweet Poppy Overall (Session)", "The Last Row of Turnips and Other Airs", "The Minnow Buoy", "The Parcel Boat", "The Wagon Is Wet", "Whistling Jug", "Widdershins Fair", "Wayward Stepladder", "The Wild Roofer", "Yellow Banks and Bridges"]
demo = {re.search(r'title: "(.*)"', t := p.read_text())[1]: t.split('---\n', 2)[2].strip() for p in sorted(pathlib.Path('demo').glob('*.md'))}
parts = itertools.cycle([s for b in demo.values() for s in re.split(r'\n\n(?=## )', b)])
TAB = "## Riff\n```\n   Dm                  C\ne|-5---5-5--------10---8---|-10---10---8--8--7-7-7--5--|\nB|-6---6-6--------10---8---|-10---10---8--8--8-8-8--6--|\n```"
out = []
for i, t in enumerate(T):
    n = [2, 3, 4, 5, 7, 9][i % 6]
    b = [next(parts) for _ in range(n)]
    if i % 5 == 0: b.append("## Bridge\n" + " ".join(["[F]"] * 4 + ["[A#]"] * 2 + ["[F]"] * 6 + ["[C]", "[C]", "[Dm]"]))
    if i % 7 == 0: b.append(TAB)
    if i % 6 == 1: b.append("## Outro\n[Cmaj7]E[F#m11]ven a [D*]very long line with [G7sus4]many [C#m7b5]narrow [A]places in it, to [Bm]see how the page [E7]copes when it [G]cannot fit")
    out.append(dict(title=t, artist="Test Players" if i % 4 == 0 else "", key="G" if i % 3 == 0 else "", capo=0, tempo=0, body=demo.get(t) or "\n\n".join(b), notes="Two chords fell inside a word." if i % 2 else "", checked=False, page=i + 1))
pathlib.Path('test/songs.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))

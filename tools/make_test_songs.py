"""Make test/songs.json: thirty songs for the tests, with old titles and public domain words from demo/."""
import itertools, json, pathlib, re
T = ["Arthur McBride", "Barbara Allen", "Black Velvet Band", "Boston Burglar", "Carrickfergus", "Danny Boy", "Darling Nelly Gray", "Down by the Salley Gardens", "Early One Morning", "Fare Thee Well", "Finnegan’s Wake", "Greensleeves", "Home on the Range", "I Know My Love", "Loch Lomond", "Lowlands Away", "Molly Malone", "My Bonnie", "Rocky Road to Dublin", "Shenandoah", "Sweet Polly Oliver (Session)", "The Last Rose of Summer and Other Airs", "The Minstrel Boy", "The Parting Glass", "The Water Is Wide", "Whiskey Johnny", "Widecombe Fair", "Wayfaring Stranger", "The Wild Rover", "Ye Banks and Braes"]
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

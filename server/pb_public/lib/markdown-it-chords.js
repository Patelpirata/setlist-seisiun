/*! Fork of markdown-it-chords 1.0.3, (c) 2019 David Hunt, MIT licence: see markdown-it-chords.LICENSE
 *  Changes for the band songbook:
 *  - each chord takes up its own width, so chords over short words never print on top of each other
 *  - a chord stays attached to its word, and lines wrap only between words
 *  - chords may end in a star, as in [A*]
 *  - rows of bars or chords alone, as in | [C] | [G] |, are printed on one line
 *  - chords win over Markdown links, so [E](spoken words) is a chord followed by a bracket
 */
(function (root) {
'use strict'
const CHORD_TEST = /^\[[A-G][b#♭♯]*(?:M|Δ|[Mm]aj|m|[Mm]in|-|–|[Dd]im|o|°|ø|[Aa]ug|\+|[Ss]usp?|[Aa]dd)?(?:1?[\d])?(?:(?:[\(\/,]?(?:[-–+Δob#♭♯]|[Mm]aj|[Mm]in|[Ss]usp?)?[0-9]+\)?)*)?(?:\/[A-G][b#♭♯]*)?\*?(?:\|[XxOo\d,\(\)]{3,})?\]/
const DIAGRAM_REGEX = /^\[(?:[XxOo\d,\(\)]{3,})\]/

function chords(state, silent) {
	if (state.src.charCodeAt(state.pos) !== 0x5B/* [ */) return false
	const tail = state.src.slice(state.pos)
	const match = tail.match(CHORD_TEST) || tail.match(DIAGRAM_REGEX)
	if (!match) return false
	if (!silent) {
		const inner = match[0].slice(1, -1), bar = inner.indexOf('|'), only = !CHORD_TEST.test(match[0])
		const token = state.push('chord', '', 0)
		token.content = only ? '' : (bar < 0 ? inner : inner.slice(0, bar))
		token.meta = { diagram: only ? parseDiagram(inner) : bar < 0 ? false : parseDiagram(inner.slice(bar + 1)) }
	}
	state.pos += match[0].length
	return true
}

function parseDiagram(diagram) {
	if (!diagram) return false

	const fr = '|',																// pipe
				nt = String.fromCharCode(0x2016),				// double pipe
				str = String.fromCharCode(0x0336),			// combining long stroke overlay
				str0 = String.fromCharCode(0x0335),			// combining short stroke overlay
				sp = String.fromCharCode(0xa0),					// non-breaking space
				finger = String.fromCharCode(0x25cf),		// black circle
				optional = String.fromCharCode(0x25cb)	// white circle

	let min = 99, 	// minimum used fret
			max = 0,		// maximum used fret
			fret, 			// fret number on which to place character
			frets,			// whether to show the frets for a line (first and last lines should not)
			char, 			// character to place on fret
			nut = str0,		// the beginning of a line
			line,				// a single line
			lines = [] 	// the rendered lines



	// Remove wrappers and separators
	diagram = diagram.replace(/[\[\]|]/g, '').replace(/[Oo]/g, '0')

	// Split diagram (commas are used for frets beyond 9)
	diagram = /,/.test(diagram) ? diagram.split(',') : diagram.match(/\(?[XxOo\d]\)?/g)

	// Reverse the diagram
	diagram.reverse()

	// Gather raw numbers and get minimum fret
	diagram = diagram.map(v => {

		// get the fret number
		fret = parseInt(v.replace(/[\(\)]/g, ''), 10)

		// check for min and max
		if (fret && fret < min) min = fret
		if (fret && fret > max) max = fret

		// get the proper character
		if (isNaN(fret)) char = 'x'
		else if (!fret) char = sp
		else if (/\(/.test(v)) char = optional
		else char = finger

		// return the full data
		return {
			fret: fret || 0,
			'char': char,
		}
	})

	// don't capo if a chord is within the first four frets
	if (max <= 4) min = 1
	// make sure there are at least three frets
	if (max - min < 2) max++

	// render fret number and strings, if needed
	/* istanbul ignore else */
	if (min > 1) {
		lines.push(`${sp}${min}fr`)
		nut = str
	}

	// render each position of the diagram
	diagram.forEach((o, idx) => {
		frets = idx && (idx < (diagram.length - 1))
		// initial space or x
		line = o.char === 'x' ? 'x' : sp
		// first fret of line
		line += `${frets ? nt : sp}${nut}`
		for (let i = min; i <= max; i++) {
			// character in position
			line += i === o.fret ? o.char : `${sp}${str}`
			// string and fret after
			line += `${frets ? fr : sp}${str}`
		}
		lines.push(`${line}`)
	})

	return lines
}

// Gather chords and the text after them into words: [{chord, diagram, text}, ...]
function group(state) {
	for (const block of state.tokens) {
		if (block.type !== 'inline' || !block.children.some(t => t.type === 'chord')) continue
		const out = []
		let word = null, pending = null
		const push = seg => {
			if (!word) { word = new state.Token('chord_word', '', 0); word.meta = []; out.push(word) }
			word.meta.push(seg)
			if (/\s$/.test(seg.text)) word = null
		}
		const flush = () => { if (pending) { push(pending); pending = null } }
		for (const t of block.children) {
			if (t.type === 'chord') {
				if (pending) { flush(); word = null }
				pending = { chord: t.content, diagram: t.meta.diagram, text: '' }
			} else if (t.type === 'text') {
				for (const bit of t.content.match(/\S+\s*|\s+/g) || []) {
					if (pending) { pending.text = bit; flush() } else push({ chord: '', text: bit })
				}
			} else { flush(); word = null; out.push(t) }
		}
		flush()
		// A line of bars or of chords alone, such as | [C] | [G] |, prints its chords in the row itself
		let line = []
		const end = () => {
			const text = line.flatMap(t => t.meta.map(s => s.text)).join('')
			if (/^\s*\|/.test(text) || !/[^\s().,x\d-]/.test(text)) line.forEach(t => { t.info = 'row' })
			line = []
		}
		for (const t of out) { if (t.type === 'chord_word') line.push(t); else if (/break$/.test(t.type)) end() }
		end()
		block.children = out
	}
}

function plugin(md) {
	const esc = md.utils.escapeHtml
	const pretty = c => esc(c.replace(/#/g, '♯').replace(/([A-G])b/g, '$1♭').replace(/b(\d)/g, '♭$1'))
	md.inline.ruler.before('link', 'chords', chords)
	md.core.ruler.after('inline', 'chord_words', group)
	md.renderer.rules.chord_word = (tokens, i) => '<span class="cw' + (tokens[i].info ? ' row' : '') + '">' + tokens[i].meta.map(s =>
		'<span class="cs' + (s.text.trim() ? '' : ' bare') + '">' + (s.chord || s.diagram ? '<b class="chord">' + pretty(s.chord) + '</b>' : '')
		+ (s.diagram ? '<span class="diagram">' + s.diagram.map(esc).join('<br>') + '</span>' : '')
		+ '<span class="ly">' + esc(s.text) + '</span></span>').join('') + '</span>'
	// Song text is not prose: line breaks count, and indents or underlines mean nothing special
	md.disable(['code', 'reference', 'lheading'])
}

// Is this text, without its brackets, a chord that would be displayed?
plugin.isChord = c => { const m = `[${c}]`.match(CHORD_TEST); return !!m && m[0].length === c.length + 2 }

if (typeof module !== 'undefined') module.exports = plugin
else root.markdownitChords = plugin
})(typeof self !== 'undefined' ? self : this)

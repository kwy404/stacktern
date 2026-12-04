# stacktern site: design note

Direction: a naturalist field journal. A stack trace is a specimen collected in
the wild; parsing it pins every frame to a labelled card. The tern is drawn as a
pencil and watercolor field sketch, never as a flat mascot.

## Type
- Fraunces (variable, soft optical sizes, italic) for display: headings read like
  a printed natural history plate.
- Literata for text: a book face made for long reading.
- Caveat for handwritten annotations, arrows and margin notes.
- DM Mono for code and specimen labels.
- Japanese: Shippori Mincho for text and Klee One for the handwritten notes.

## Palette
Light, archival paper:
- paper `#f3ead7`, paper shade `#e9dcc0`, card `#fbf6ea`
- iron gall ink `#1f2a44`, faded ink `#55596a`
- stamp rust `#b4432a`, brass pin `#b88a2e`, botanical green `#4f6b3a`, sea wash `#5f87a3`

Dark, a museum archive at night under a desk lamp:
- walnut `#14110e`, mat board `#1e1a16`, card `#26211b`
- bone ink `#ece3cf`, faded `#b5aa93`
- lamp gold `#e6b864`, rust `#e0795b`, green `#9db57f`, blue `#8fb3cc`
- the page is lit by a warm radial lamp that follows the pointer

## Grid
A journal spread: a 12 column grid with a center gutter. Sections are pages with
a plate number in the margin ("Plate I" to "Plate VII"), handwritten notes in the
outer margin, and paper that shifts tone from page to page. No bento, no aurora,
no tilted window.

## Hero
Left page: the headline set in Fraunces with one italic phrase underlined by a
hand drawn ink stroke, the lead, a brass "Open the specimen table" button and the
install command written on a paper luggage tag. Right page: a torn field sample
card holding a raw stack, three rubber stamps (V8, SpiderMonkey, JavaScriptCore)
and the parsed frames pinned below as specimen labels. The field sketch tern
glides across the gutter with construction lines and handwritten measurements.

## Motion
- Specimen cards drop in with a pin and settle at a slight angle.
- Annotation arrows draw themselves (stroke dash offset) when they scroll in.
- In dark mode the desk lamp follows the pointer.
- Everything stops under prefers-reduced-motion.

## Signature interactions
1. Hovering or focusing a specimen card highlights its line in the field sample.
2. Stamping an engine in the hero relabels the sample with a stamp animation.
3. The desk lamp in the night archive follows the pointer, and the theme switch is
   a lamp pull.

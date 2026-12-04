#!/usr/bin/env node
/**
 * Re-skins a saved .drawio page without touching its geometry.
 *
 * Only the palette is rewritten: every `#RRGGBB` in the file is mapped through
 * one table, styles without a `fontColor` get the theme's text colour, and the
 * page background is set on <mxGraphModel>. Layout, ids, labels and edges stay
 * byte-identical, so a themed file diffs cleanly against the original.
 *
 * Run: node scripts/theme.mjs <in.drawio> <dark|mono> <out.drawio>
 */
import { readFileSync, writeFileSync } from 'node:fs'

const THEMES = {
  dark: {
    background: '#161A1D',
    fontColor: '#E6EAF0',
    colors: {
      '#FFFFFF': '#232A30', // module fill
      '#666666': '#5A6670', // module stroke
      '#E8F6EF': '#15352C', // green container
      '#7FC8A9': '#3E8368',
      '#EAF1FB': '#17293F', // blue container
      '#8FB8E4': '#3B6699',
      '#EEF6F0': '#17352B',
      '#B3B3B3': '#3A4248', // outer frame
      '#555555': '#8A949C', // edge
      '#F5F5F5': '#20262B', // spec bar
      '#CCCCCC': '#3A4248',
      '#444444': '#C8D0D6',
    },
  },
  mono: {
    background: '#FFFFFF',
    fontColor: '#333333',
    colors: {
      '#FFFFFF': '#FFFFFF',
      '#666666': '#9A9A9A',
      '#E8F6EF': '#F4F4F4',
      '#7FC8A9': '#C0C0C0',
      '#EAF1FB': '#FAFAFA',
      '#8FB8E4': '#C8C8C8',
      '#EEF6F0': '#F6F6F6',
      '#B3B3B3': '#D0D0D0',
      '#555555': '#777777',
      '#F5F5F5': '#F7F7F7',
      '#CCCCCC': '#DCDCDC',
      '#444444': '#333333',
    },
  },
}

const [input, themeName, output] = process.argv.slice(2)
if (!input || !THEMES[themeName] || !output) {
  console.error('usage: node scripts/theme.mjs <in.drawio> <dark|mono> <out.drawio>')
  process.exit(2)
}

const theme = THEMES[themeName]
let text = readFileSync(input, 'utf8')

// One pass, so a colour mapped to another mapped colour cannot be remapped.
text = text.replace(/#[0-9A-Fa-f]{6}/g, token => theme.colors[token.toUpperCase()] ?? token)

// Everything that renders text keeps its explicit colour; the rest inherits.
text = text.replace(/style="([^"]*)"/g, (whole, style) => {
  if (/fontColor=/.test(style)) return whole
  return `style="${style.replace(/;$/, '')};fontColor=${theme.fontColor};"`
})

// An edge label paints its own background, which stays white whatever the page
// background is — on a dark page it becomes a white pill with invisible text.
// Vertex labels need nothing: the shape already supplies their background.
text = text.replace(/<mxCell\b[^>]*>/g, tag => {
  if (!/\bedge="1"/.test(tag)) return tag
  return tag.replace(/style="([^"]*)"/, (whole, style) =>
    /labelBackgroundColor=/.test(style) ? whole : `style="${style.replace(/;$/, '')};labelBackgroundColor=${theme.background};"`)
})

text = text.replace(/<mxGraphModel([^>]*)>/, (whole, attrs) =>
  /background=/.test(attrs) ? whole : `<mxGraphModel${attrs} background="${theme.background}">`)

writeFileSync(output, text)
console.log(`themed ${output} (${themeName})`)

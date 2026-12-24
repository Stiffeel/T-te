import {build} from 'esbuild'
import {fsrs,createEmptyCard,Rating} from 'ts-fsrs'
import assert from 'node:assert/strict'
const now=new Date(),card=fsrs().next(createEmptyCard(now),now,Rating.Good).card
assert(card.due>now)
await build({stdin:{contents:"import {fsrs,createEmptyCard,Rating} from 'ts-fsrs'; globalThis.ToteFSRS={fsrs,createEmptyCard,Rating}",resolveDir:process.cwd()},bundle:true,format:'iife',outfile:'scheduler.js'})

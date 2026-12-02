import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { load } from './helpers/load-typescript.mjs'

const { buildSbfpProgressDocx } = load('src/lib/sbfp-progress-docx.ts')

function makeRowXml(cellCount) {
  const cells = Array.from({ length: cellCount }, () => '<w:tc><w:p><w:r><w:t>x</w:t></w:r></w:p></w:tc>').join('')
  return `<w:tr>${cells}</w:tr>`
}

function makeTableXml(cellCount) {
  return `<w:tbl>${makeRowXml(cellCount)}${makeRowXml(cellCount)}${makeRowXml(cellCount)}</w:tbl>`
}

test('buildSbfpProgressDocx displays per-row monitoring status in Table 1 while counting summary once per hierarchy SDO', () => {
  const docXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    '<w:p><w:r><w:t>A total of ninety-three (93) SDOs are covered</w:t></w:r></w:p>' +
    makeTableXml(7) +
    makeTableXml(3) +
    makeTableXml(3) +
    makeTableXml(3) +
    makeTableXml(4) +
    makeTableXml(4) +
    '</w:body></w:document>'

  const templateBytes = zipSync({ 'word/document.xml': strToU8(docXml) })

  const outputBytes = buildSbfpProgressDocx(templateBytes, {
    monthLabel: 'December',
    monthEnd: '2026-12-31',
    schoolYear: '2026-2027',
    dbYear: 2026,
    centers: ['MMSU'],
    procurements: [
      {
        region: 'I',
        sdo: 'ILOCOS NORTE - PM',
        center: 'MMSU',
        procurement_status: 'Awarded (Ongoing Delivery)',
        rowStatus: 'Awarded (Ongoing Delivery)',
        reportStatus: 'Awarded (Ongoing Delivery)',
        reportSdoKey: 'mmsu|ilocos norte',
        milk_type: 'PM',
        packs_to_deliver: 236_100,
        reportDelivered: 10_960,
      },
      {
        region: 'I',
        sdo: 'ILOCOS NORTE - SM',
        center: 'MMSU',
        procurement_status: 'Completed',
        rowStatus: 'Completed',
        reportStatus: 'Awarded (Ongoing Delivery)',
        reportSdoKey: 'mmsu|ilocos norte',
        milk_type: 'SM',
        packs_to_deliver: 76_061,
        reportDelivered: 76_061,
      },
    ],
    ppmp: [],
    hiring: [],
    finance: [],
  })

  const outXml = strFromU8(unzipSync(outputBytes)['word/document.xml'])

  // Table 1 body rows must retain each contract row's actual SBFP Monitoring status
  assert.match(outXml, /ILOCOS NORTE - PM[\s\S]*?Awarded \(Ongoing Delivery\)/)
  assert.match(outXml, /ILOCOS NORTE - SM[\s\S]*?Completed/)

  // Narrative summary & TOTAL row must still count 1 SDO once under hierarchy status (Awarded (Ongoing Delivery), 0 Completed)
  assert.match(outXml, /A total of 1 SDOs are covered/)
  assert.match(outXml, /1 in ongoing delivery/)
  assert.match(outXml, /and 0 completed/)
  assert.match(outXml, /Awarded \(Ongoing Delivery\) - 1[\s\S]*?Completed - 0/)
})

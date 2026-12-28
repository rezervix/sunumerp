/**
 * Takvim Parça 1 — Saf Mantık Doğrulama Betiği (Sunucusuz, <5sn)
 * 20 elle doğrulanmış senaryo: RRULE (haftalık/aylık/yıllık, 31. gün kuralı, N. haftanın günü),
 * EXDATE & override, "bu ve sonrakiler" seri bölme, DST geçişleri (ilkbahar/sonbahar),
 * tüm gün/çok günlü tarihler, çakışma & alternatif önerisi, ızgara/şerit yerleşimi, ICS gidiş-dönüş & gizlilik.
 */

import assert from "node:assert/strict"
import {
  addDaysToYmd,
  allDayYmdToUtcBounds,
  formatSecondaryTimezoneBadge,
  getIsoWeekNumber,
  getTimeHmInTimezone,
  getZonedParts,
  zonedLocalToUtc,
} from "../lib/calendar/pure/timezone"
import {
  describeRRuleTr,
  expandRecurringEvent,
  parseRRule,
  serializeRRule,
  splitRecurrenceSeries,
} from "../lib/calendar/pure/recurrence"
import { detectConflicts } from "../lib/calendar/pure/conflicts"
import { layoutDayTimeGridEvents, layoutWeekMultiDayBars } from "../lib/calendar/pure/layout"
import { generateIcsCalendar, parseIcsCalendar } from "../lib/calendar/pure/ics"
import { DEFAULT_WEEKLY_SCHEDULE } from "../lib/calendar/pure/palette"

let passed = 0
function test(name: string, fn: () => void) {
  fn()
  passed++
  console.log(`  [OK] ${passed}. ${name}`)
}

console.log("Takvim Saf Mantık Testi başlatılıyor...")

// 1. Haftalık belirli günler (Pzt-Çar-Cum, 6 adet)
test("Haftalık tekrar (Pzt-Çar-Cum, COUNT=6)", () => {
  const occs = expandRecurringEvent(
    {
      startDate: zonedLocalToUtc({ year: 2026, month: 12, day: 7, hour: 10, minute: 0 }, "Europe/Istanbul").toISOString(),
      endDate: zonedLocalToUtc({ year: 2026, month: 12, day: 7, hour: 11, minute: 0 }, "Europe/Istanbul").toISOString(),
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR;COUNT=6",
    },
    { rangeStart: "2026-12-01T00:00:00Z", rangeEnd: "2026-12-31T23:59:59Z" }
  )
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2026-12-07", "2026-12-09", "2026-12-11", "2026-12-14", "2026-12-16", "2026-12-18"]
  )
})

// 2. İki haftada bir (INTERVAL=2)
test("İki haftada bir tekrar (INTERVAL=2)", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2026-12-08T07:00:00.000Z",
      endDate: "2026-12-08T08:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU;COUNT=3",
    },
    { rangeStart: "2026-12-01T00:00:00Z", rangeEnd: "2027-02-01T00:00:00Z" }
  )
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2026-12-08", "2026-12-22", "2027-01-05"]
  )
})

// 3. Aylık "ayın N. haftanın günü" (ayın 2. Salısı)
test("Aylık 'ayın 2. Salısı' kuralı (BYDAY=2TU)", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2026-12-08T08:00:00.000Z",
      endDate: "2026-12-08T09:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=MONTHLY;BYDAY=2TU;COUNT=4",
    },
    { rangeStart: "2026-12-01T00:00:00Z", rangeEnd: "2027-04-30T23:59:59Z" }
  )
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2026-12-08", "2027-01-12", "2027-02-09", "2027-03-09"]
  )
})

// 4. Aylık son Cuma (-1FR)
test("Aylık 'son Cuma' kuralı (BYDAY=-1FR)", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2026-12-25T11:00:00.000Z",
      endDate: "2026-12-25T12:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=MONTHLY;BYDAY=-1FR;COUNT=3",
    },
    { rangeStart: "2026-12-01T00:00:00Z", rangeEnd: "2027-03-31T23:59:59Z" }
  )
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2026-12-25", "2027-01-29", "2027-02-26"]
  )
})

// 5. Ay sonu 31. gün kuralı (clamp: Oca 31 -> Şub 28 -> Mar 31 -> Nis 30; taşma YOK!)
test("Ay sonu 31. gün kuralı (varsayılan ay sonuna çekme — 3 Mart taşması yok)", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2027-01-31T07:00:00.000Z",
      endDate: "2027-01-31T08:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=MONTHLY;BYMONTHDAY=31;COUNT=4",
    },
    { rangeStart: "2027-01-01T00:00:00Z", rangeEnd: "2027-05-05T00:00:00Z" }
  )
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]
  )
})

// 6. Ay sonu 31. gün katı RFC modu (strictMonthDay=true: sadece 31 çeken aylar)
test("Ay sonu 31. gün kuralı (strictMonthDay=true sadece 31 günlü aylar)", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2027-01-31T07:00:00.000Z",
      endDate: "2027-01-31T08:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=MONTHLY;BYMONTHDAY=31;COUNT=3",
    },
    { rangeStart: "2027-01-01T00:00:00Z", rangeEnd: "2027-06-01T00:00:00Z", strictMonthDay: true }
  )
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2027-01-31", "2027-03-31", "2027-05-31"]
  )
})

// 7. Yıllık tekrar + artık yıl 29 Şubat kuralı
test("Yıllık tekrar ve 29 Şubat artık yıl davranışı", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2024-02-29T09:00:00.000Z",
      endDate: "2024-02-29T10:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=YEARLY;COUNT=5",
    },
    { rangeStart: "2024-01-01T00:00:00Z", rangeEnd: "2028-12-31T23:59:59Z" }
  )
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2024-02-29", "2025-02-28", "2026-02-28", "2027-02-28", "2028-02-29"]
  )
})

// 8. EXDATE (skip) ve Override (tek oluşum değiştirme)
test("Tek oluşumu atlama (EXDATE) ve tek oluşumu değiştirme (override)", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2026-12-07T07:00:00.000Z", // 10:00 İstanbul
      endDate: "2026-12-07T08:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=WEEKLY;BYDAY=MO;COUNT=4",
      exceptions: [
        { eventId: "e1", occurrenceDate: "2026-12-14", exceptionType: "skip" },
        {
          eventId: "e1",
          occurrenceDate: "2026-12-21",
          exceptionType: "override",
          overrideStartDate: "2026-12-22T11:00:00.000Z",
          overrideEndDate: "2026-12-22T12:30:00.000Z",
          overrideTitle: "Özel Taşınmış Haftalık",
        },
      ],
    },
    { rangeStart: "2026-12-01T00:00:00Z", rangeEnd: "2026-12-31T23:59:59Z" }
  )
  assert.equal(occs.length, 3)
  assert.deepEqual(
    occs.map((o) => o.occurrenceDate),
    ["2026-12-07", "2026-12-21", "2026-12-28"]
  )
  assert.equal(occs[1].isException, true)
  assert.equal(occs[1].overrideTitle, "Özel Taşınmış Haftalık")
  assert.equal(occs[1].startDate, "2026-12-22T11:00:00.000Z")
})

// 9. "Bu ve sonrakiler" (this_and_following) seri bölme
test("'Bu ve sonrakiler' seri bölme (UNTIL kırpma + kalan COUNT hesabı)", () => {
  const split = splitRecurrenceSeries(
    {
      startDate: "2026-12-07T07:00:00.000Z",
      endDate: "2026-12-07T08:00:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=WEEKLY;BYDAY=MO;COUNT=5",
      exceptions: [
        { eventId: "e1", occurrenceDate: "2026-12-14", exceptionType: "skip" },
        { eventId: "e1", occurrenceDate: "2026-12-28", exceptionType: "skip" },
      ],
    },
    "2026-12-21",
    {
      startDate: "2026-12-21T11:00:00.000Z",
      endDate: "2026-12-21T12:00:00.000Z",
    }
  )
  assert.equal(split.masterFullyReplaced, false)
  assert.ok(split.truncatedMasterRule?.includes("UNTIL=20261220T235959Z"))
  assert.ok(split.newSeriesRule?.includes("COUNT=3"))
  assert.equal(split.masterExceptions.length, 1)
  assert.equal(split.movedExceptions.length, 1)
  assert.equal(split.movedExceptions[0].occurrenceDate, "2026-12-28")
})

// 10. Sonsuz seride pencere sınırı (infinite series bounded window)
test("Sonsuz günlük seride pencere sınırlaması", () => {
  const occs = expandRecurringEvent(
    {
      startDate: "2026-01-01T06:00:00.000Z",
      endDate: "2026-01-01T06:30:00.000Z",
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Istanbul",
      recurrenceRule: "FREQ=DAILY",
    },
    { rangeStart: "2026-12-09T00:00:00Z", rangeEnd: "2026-12-15T23:59:59Z" }
  )
  assert.equal(occs.length, 7)
  assert.equal(occs[0].occurrenceDate, "2026-12-09")
  assert.equal(occs[6].occurrenceDate, "2026-12-15")
})

// 11. DST İlkbahar Geçişi — Europe/Berlin 2027-03-28 (02:00 CET -> 03:00 CEST)
test("DST ilkbahar geçişinde tekrarlı yerel saatin korunması (Europe/Berlin 10:00)", () => {
  const startUtc = zonedLocalToUtc({ year: 2027, month: 3, day: 21, hour: 10, minute: 0 }, "Europe/Berlin")
  const endUtc = zonedLocalToUtc({ year: 2027, month: 3, day: 21, hour: 11, minute: 0 }, "Europe/Berlin")
  const occs = expandRecurringEvent(
    {
      startDate: startUtc.toISOString(),
      endDate: endUtc.toISOString(),
      allDay: false,
      allDayStartDate: null,
      allDayEndDate: null,
      timezone: "Europe/Berlin",
      recurrenceRule: "FREQ=WEEKLY;BYDAY=SU;COUNT=3",
    },
    { rangeStart: "2027-03-15T00:00:00Z", rangeEnd: "2027-04-10T00:00:00Z" }
  )
  assert.equal(occs.length, 3)
  // 21 Mart (CET, UTC+1 -> 09:00Z), 28 Mart (CEST, UTC+2 -> 08:00Z), 4 Nisan (CEST -> 08:00Z)
  assert.equal(occs[0].startDate, "2027-03-21T09:00:00.000Z")
  assert.equal(occs[1].startDate, "2027-03-28T08:00:00.000Z")
  assert.equal(occs[2].startDate, "2027-04-04T08:00:00.000Z")
  // Hepsi Berlin yerel saatinde tam 10:00 olmalı!
  for (const o of occs) {
    assert.equal(getTimeHmInTimezone(o.startDate, "Europe/Berlin"), "10:00")
  }
})

// 12. DST İlkbahar boş saat atlama (2027-03-28 02:30 Europe/Berlin var olmaz -> 03:30)
test("DST ilkbahar boş yerel saat çözümü (Europe/Berlin 2027-03-28 02:30)", () => {
  const dt = zonedLocalToUtc({ year: 2027, month: 3, day: 28, hour: 2, minute: 30 }, "Europe/Berlin")
  const parts = getZonedParts(dt, "Europe/Berlin")
  assert.equal(parts.day, 28)
  assert.equal(parts.hour, 3)
  assert.equal(parts.minute, 30)
})

// 13. DST Sonbahar geri alımı (Europe/Berlin 2026-10-25 02:30 -> ilk gerçekleşme CEST UTC+2 = 00:30Z)
test("DST sonbahar çift saat çözümü + ikincil zaman dilimi etiketi", () => {
  const dt = zonedLocalToUtc({ year: 2026, month: 10, day: 25, hour: 2, minute: 30 }, "Europe/Berlin")
  assert.equal(dt.toISOString(), "2026-10-25T00:30:00.000Z")
  const badge = formatSecondaryTimezoneBadge("2026-12-09T09:00:00.000Z", "Europe/Berlin", "Europe/Istanbul")
  assert.equal(badge, "Berlin 10:00")
  assert.equal(formatSecondaryTimezoneBadge("2026-12-09T09:00:00.000Z", "Europe/Istanbul", "Europe/Istanbul"), null)
})

// 14. Tüm gün & çok günlü etkinlikler (zaman diliminden bağımsız medeni tarih)
test("Tüm gün çok günlü etkinlikler (saat içermeyen medeni tarih)", () => {
  const bounds = allDayYmdToUtcBounds("2026-12-10", "2026-12-12")
  assert.equal(bounds.allDayStartDate, "2026-12-10")
  assert.equal(bounds.allDayEndDate, "2026-12-12")
  assert.equal(addDaysToYmd("2026-12-30", 3), "2027-01-02")
  assert.equal(getIsoWeekNumber("2026-12-09"), 50)
})

// 15. Çakışma tespiti: kaynak çakışması (error) + kişi çakışması + alternatif slot önerisi
test("Çakışma tespiti (kaynak engeli, kişi uyarısı, çalışma saati dışı ve alternatif slot)", () => {
  const res = detectConflicts(
    {
      startDate: "2026-12-09T07:00:00.000Z", // 10:00 İstanbul
      endDate: "2026-12-09T08:00:00.000Z", // 11:00 İstanbul
      ownerId: "u1",
      resourceIds: ["room-a"],
      timezone: "Europe/Istanbul",
    },
    {
      existingOccurrences: [
        {
          eventId: "ev-existing",
          title: "Gizli Kurul",
          isMaskedPrivate: true,
          startDate: "2026-12-09T07:30:00.000Z",
          endDate: "2026-12-09T08:30:00.000Z",
          ownerId: "u1",
          resourceIds: ["room-a"],
        },
      ],
      resourcesById: { "room-a": { id: "room-a", name: "Toplantı Odası A" } },
      usersById: { u1: { id: "u1", fullName: "Murat Çiçek" } },
      workingHours: {
        id: "wh1",
        branchId: "b1",
        scopeType: "user",
        userId: "u1",
        department: null,
        timezone: "Europe/Istanbul",
        weekStartDay: 1,
        schedule: DEFAULT_WEEKLY_SCHEDULE,
      },
    }
  )
  assert.equal(res.hasBlockingConflict, true)
  assert.ok(res.conflicts.some((c) => c.kind === "resource_overlap" && c.severity === "error"))
  assert.ok(res.conflicts.some((c) => c.kind === "owner_overlap" && c.severity === "warning"))
  // Özel etkinlik başlığı sızmamalı!
  assert.ok(res.conflicts.every((c) => !c.message.includes("Gizli Kurul")))
  assert.ok(res.conflicts.some((c) => c.message.includes("Meşgul")))
  assert.ok(res.suggestions.length >= 1)
})

// 16. Tatil, izin ve çalışma saati dışı uyarıları
test("Tatil, personel izin ve mesai dışı uyarıları", () => {
  const res = detectConflicts(
    {
      startDate: "2027-01-01T16:30:00.000Z", // 19:30 İstanbul (mesai dışı + Yılbaşı tatili)
      endDate: "2027-01-01T17:30:00.000Z",
      ownerId: "u2",
      timezone: "Europe/Istanbul",
    },
    {
      existingOccurrences: [],
      workingHours: {
        id: "wh1",
        branchId: "b1",
        scopeType: "default",
        userId: null,
        department: null,
        timezone: "Europe/Istanbul",
        weekStartDay: 1,
        schedule: DEFAULT_WEEKLY_SCHEDULE,
      },
      holidays: [
        {
          id: "h1",
          branchId: null,
          date: "2027-01-01",
          endDate: null,
          title: "Yılbaşı",
          countryCode: "TR",
          isRecurringYearly: true,
          isWorkingDay: false,
          isSample: true,
          note: null,
        },
      ],
      leaveBlocks: [
        {
          id: "l1",
          userId: "u2",
          userName: "Melis Şen",
          startDate: "2026-12-30",
          endDate: "2027-01-03",
          leaveType: "Yıllık İzin",
          status: "APPROVED",
        },
      ],
      includeSuggestions: false,
    }
  )
  assert.equal(res.hasBlockingConflict, false)
  assert.ok(res.conflicts.some((c) => c.kind === "outside_working_hours"))
  assert.ok(res.conflicts.some((c) => c.kind === "holiday"))
  assert.ok(res.conflicts.some((c) => c.kind === "leave_day"))
})

// 17. Saatlik ızgara yan yana yerleşimi (3 çakışan etkinlik)
test("Saatlik ızgara yerleşimi (3 çakışan etkinlik yan yana)", () => {
  const positioned = layoutDayTimeGridEvents(
    [
      { id: "a", date: "2026-12-09T06:00:00.000Z", endDate: "2026-12-09T08:00:00.000Z" },
      { id: "b", date: "2026-12-09T06:30:00.000Z", endDate: "2026-12-09T07:30:00.000Z" },
      { id: "c", date: "2026-12-09T07:00:00.000Z", endDate: "2026-12-09T09:00:00.000Z" },
    ],
    "Europe/Istanbul",
    "2026-12-09"
  )
  assert.equal(positioned.length, 3)
  assert.equal(positioned[0].totalColumns, 3)
  const cols = new Set(positioned.map((p) => p.column))
  assert.equal(cols.size, 3)
})

// 18. Çok günlü şerit yerleşimi (hafta satırında lane paketleme)
test("Çok günlü etkinlik şerit yerleşimi (ay/hafta görünümü)", () => {
  const week = [
    "2026-12-07",
    "2026-12-08",
    "2026-12-09",
    "2026-12-10",
    "2026-12-11",
    "2026-12-12",
    "2026-12-13",
  ]
  const bars = layoutWeekMultiDayBars(
    [
      { id: "m1", date: "2026-12-06T00:00:00Z", allDay: true, allDayStartDate: "2026-12-06", allDayEndDate: "2026-12-09" },
      { id: "m2", date: "2026-12-08T00:00:00Z", allDay: true, allDayStartDate: "2026-12-08", allDayEndDate: "2026-12-11" },
      { id: "m3", date: "2026-12-10T00:00:00Z", allDay: true, allDayStartDate: "2026-12-10", allDayEndDate: "2026-12-14" },
    ],
    week,
    "Europe/Istanbul"
  )
  assert.equal(bars.length, 3)
  const b1 = bars.find((b) => b.event.id === "m1")!
  const b2 = bars.find((b) => b.event.id === "m2")!
  const b3 = bars.find((b) => b.event.id === "m3")!
  assert.equal(b1.continuesLeft, true)
  assert.equal(b1.startCol, 0)
  assert.equal(b1.spanCols, 3)
  assert.equal(b3.continuesRight, true)
  assert.notEqual(b1.lane, b2.lane) // m1 ve m2 çakıştığı için farklı şeritlerde
  assert.equal(b1.lane, b3.lane) // m1 Sal-Çar bitti (col 2), m3 Per başladı (col 3) -> aynı şeridi paylaşabilir!
})

// 19. ICS gidiş-dönüş (timed + all-day + RRULE + EXDATE + ATTENDEE)
test("ICS gidiş-dönüş (VEVENT, RRULE, EXDATE, tüm gün, katılımcı, UID, SEQUENCE)", () => {
  const ics = generateIcsCalendar(
    [
      {
        uid: "ev-roundtrip-1@sunum-erp",
        sequence: 3,
        title: "Haftalık Ürün, Planlama; Toplantısı",
        description: "Satır 1\nSatır 2",
        location: "Levent Ofis, Oda A",
        videoUrl: "https://meet.example.com/abc",
        startDate: "2026-12-09T07:00:00.000Z",
        endDate: "2026-12-09T08:00:00.000Z",
        timezone: "Europe/Istanbul",
        recurrenceRule: "FREQ=WEEKLY;BYDAY=WE;COUNT=4",
        exdates: ["2026-12-16"],
        status: "scheduled",
        visibility: "team",
        attendees: [
          {
            userId: null,
            email: "melis@cicekana.com",
            displayName: "Melis Şen",
            role: "required",
            responseStatus: "accepted",
          },
        ],
      },
      {
        uid: "ev-allday-2@sunum-erp",
        sequence: 1,
        title: "Yıllık Fuar",
        startDate: "2026-12-14T00:00:00.000Z",
        endDate: "2026-12-16T23:59:59.000Z",
        allDay: true,
        allDayStartDate: "2026-12-14",
        allDayEndDate: "2026-12-16",
      },
    ],
    { maskPrivate: false }
  )

  const parsed = parseIcsCalendar(ics, "Europe/Istanbul")
  assert.equal(parsed.warnings.length, 0)
  assert.equal(parsed.events.length, 2)

  const e1 = parsed.events[0]
  assert.equal(e1.uid, "ev-roundtrip-1@sunum-erp")
  assert.equal(e1.sequence, 3)
  assert.equal(e1.title, "Haftalık Ürün, Planlama; Toplantısı")
  assert.equal(e1.description, "Satır 1\nSatır 2")
  assert.equal(e1.location, "Levent Ofis, Oda A")
  assert.equal(e1.recurrenceRule, "FREQ=WEEKLY;BYDAY=WE;COUNT=4")
  assert.deepEqual(e1.exdates, ["2026-12-16"])
  assert.equal(e1.attendees.length, 1)
  assert.equal(e1.attendees[0].email, "melis@cicekana.com")
  assert.equal(e1.attendees[0].responseStatus, "accepted")

  const e2 = parsed.events[1]
  assert.equal(e2.allDay, true)
  assert.equal(e2.allDayStartDate, "2026-12-14")
  assert.equal(e2.allDayEndDate, "2026-12-16")
})

// 20. ICS özel etkinlik maskeleme (hiçbir gizli detay sızmaz) + RRULE Türkçe özet
test("ICS özel etkinlik maskeleme ('Meşgul') ve RRULE ayrıştırma/Türkçe özet", () => {
  const ics = generateIcsCalendar(
    [
      {
        uid: "ev-secret-1@sunum-erp",
        title: "Çok Gizli Maaş Görüşmesi",
        description: "Gizli tutar 250.000 TL",
        location: "Yönetim Katı 9",
        videoUrl: "https://secret.example.com/room",
        startDate: "2026-12-10T10:00:00.000Z",
        endDate: "2026-12-10T11:00:00.000Z",
        visibility: "private",
        attendees: [
          {
            userId: null,
            email: "cfo@cicekana.com",
            displayName: "CFO",
            role: "required",
            responseStatus: "accepted",
          },
        ],
      },
    ],
    { maskPrivate: true }
  )
  assert.ok(ics.includes("SUMMARY:Meşgul"))
  assert.ok(!ics.includes("Maaş"))
  assert.ok(!ics.includes("250.000"))
  assert.ok(!ics.includes("Yönetim Katı"))
  assert.ok(!ics.includes("secret.example.com"))
  assert.ok(!ics.includes("cfo@cicekana.com"))

  const parsedRule = parseRRule("RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE")
  assert.ok(parsedRule)
  assert.equal(serializeRRule(parsedRule!), "FREQ=WEEKLY;BYDAY=MO,WE")
  assert.equal(describeRRuleTr("FREQ=WEEKLY;BYDAY=MO,WE"), "Her hafta (Pzt, Çar)")
})

console.log(`\n✅ Toplam ${passed}/20 saf takvim mantığı senaryosu başarıyla geçti.`)

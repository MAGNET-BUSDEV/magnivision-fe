import { describe, it, expect } from "vitest";
import { describeEvent, groupByHour, isAlert, typeLabel } from "./activity";

describe("describeEvent", () => {
  it("words known event types", () => {
    expect(describeEvent({ type: "vehicle_crossing", data: { vehicleType: "CAR", plate: "B 1234 XY", direction: "ENTRY" } }).title).toBe(
      "Car B 1234 XY entered",
    );
    expect(describeEvent({ type: "vehicle_crossing", data: { vehicleType: "bus", plate: "", direction: "EXIT" } })).toEqual({
      title: "Bus left",
      detail: "No plate read",
    });
    expect(describeEvent({ type: "cashier_unattended", data: { absentSec: 250 } }).title).toBe("Desk unattended for 4 min");
    expect(describeEvent({ type: "horse_crossing", data: { direction: "RETURN" } }).title).toBe("Horse came back");
    expect(describeEvent({ type: "capacity_alert", data: { level: "full", occupancy: 80, maxCapacity: 80 } })).toEqual({
      title: "Food court is full",
      detail: "80 of 80 guests",
    });
  });

  it("falls back to the type name", () => {
    expect(describeEvent({ type: "line_crossing", data: {} }).title).toBe("Line crossing");
    expect(typeLabel("people.counted")).toBe("People counted");
  });

  it("marks warnings and criticals as alerts", () => {
    expect(isAlert("critical")).toBe(true);
    expect(isAlert("WARNING")).toBe(true);
    expect(isAlert("info")).toBe(false);
  });
});

describe("groupByHour", () => {
  it("puts the last 10 minutes under Now, then groups by hour", () => {
    const now = Date.parse("2026-12-04T03:42:00Z");
    const rows = [
      { time: "2026-12-04T03:40:00Z" },
      { time: "2026-12-04T03:20:00Z" },
      { time: "2026-12-04T03:05:00Z" },
      { time: "2026-12-04T02:50:00Z" },
    ];
    const hourOf = (iso: string) => String(new Date(iso).getUTCHours()).padStart(2, "0");
    expect(groupByHour(rows, hourOf, now).map((g) => [g.label, g.rows.length])).toEqual([
      ["Now", 1],
      ["03:00 – 03:59", 2],
      ["02:00 – 02:59", 1],
    ]);
  });
});

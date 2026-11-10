---
title: CitiBike Analysis
---

# CitiBike Analysis

```js
import renderRidesByHour from "./components/citibike/ridesByHour.js";
import renderTopStations from "./components/citibike/topStations.js";

const dataset = await FileAttachment("./data/citibike.json").json();
```

## Rides by hour and year

```js
display(renderRidesByHour(dataset.ridesByHour));
```

## Top origin and destination stations

Origins are restricted to Brooklyn stations; destinations are restricted to Manhattan stations south of 60th Street.

```js
const stationYearInput = Inputs.radio(
  new Map([["2024", 2024], ["2025", 2025], ["2026", 2026]]),
  {label: "Year", value: 2024}
);
const stationYear = view(stationYearInput);
display(stationYearInput);
display(renderTopStations(dataset.topStations, stationYear));
```
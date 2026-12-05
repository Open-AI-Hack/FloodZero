"""Validate the static candidate-site fixture using only local files."""

import json
import math
from pathlib import Path


FIXTURE = Path(__file__).resolve().parents[2] / "public/sample-data/candidate-sites.json"
SOURCE = "NYC DEP catch-basin ID and coordinates; illustrative scores, costs, and hours"
TEXT_FIELDS = ("id", "name", "neighborhood", "source")
SCORES = ("floodFrequency", "obstructionScore", "vulnerabilityScore")
ESTIMATES = ("estimatedCost", "estimatedHours")
NUMERIC_FIELDS = ("latitude", "longitude", *SCORES, *ESTIMATES)
REQUIRED_FIELDS = set(TEXT_FIELDS + NUMERIC_FIELDS)
BUDGET = 25_000
CREW_HOURS = 3 * 8


def require(condition, message):
    if not condition:
        raise ValueError(message)


def reject_constant(value):
    raise ValueError(f"Invalid JSON numeric constant: {value}")


def unique_object(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "Duplicate key in a JSON object")
    return result


def validate():
    sites = json.loads(
        FIXTURE.read_text(encoding="utf-8"),
        parse_constant=reject_constant,
        object_pairs_hook=unique_object,
    )
    require(isinstance(sites, list) and 20 <= len(sites) <= 50, "Expected an array of 20–50 sites")

    ids = set()
    points = set()
    for index, site in enumerate(sites):
        row = f"Row {index + 1}"
        require(isinstance(site, dict), f"{row}: expected an object")
        missing = REQUIRED_FIELDS - site.keys()
        require(not missing, f"{row}: missing fields {sorted(missing)}")
        for field in TEXT_FIELDS:
            require(
                isinstance(site[field], str) and site[field].strip(),
                f"{row}: {field} must be a nonempty string",
            )
        for field in NUMERIC_FIELDS:
            value = site[field]
            require(
                type(value) is int or (type(value) is float and math.isfinite(value)),
                f"{row}: {field} must be a finite number",
            )

        site_id = site["id"]
        prefix, separator, unit_id = site_id.partition("-")
        require(prefix == "nycdep" and separator and unit_id.strip(), f"{row}: expected a NYC DEP ID")
        require(site["name"] == f"Catch basin {unit_id}", f"{row}: name must match the ID")
        require(site["neighborhood"] == "Gowanus study area", f"{row}: unexpected study area")
        require(site["source"] == SOURCE, f"{row}: unexpected provenance")
        require(site_id not in ids, f"{row}: duplicate ID {site_id}")
        ids.add(site_id)
        latitude = site["latitude"]
        longitude = site["longitude"]
        point = (latitude, longitude)
        require(40.665 <= latitude <= 40.684, f"{row}: latitude outside study area")
        require(-74.003 <= longitude <= -73.984, f"{row}: longitude outside study area")
        require(point not in points, f"{row}: duplicate coordinate pair {point}")
        points.add(point)

        for field in SCORES:
            require(0 <= site[field] <= 100, f"{row}: {field} outside 0–100")
        for field in ESTIMATES:
            require(site[field] > 0, f"{row}: {field} must be positive")

        expected = (
            (17 * index + 23) % 101,
            (29 * index + 11) % 101,
            (37 * index + 41) % 101,
            750 + 250 * ((7 * index) % 15),
            1 + ((5 * index) % 8),
        )
        for field, value in zip(SCORES + ESTIMATES, expected):
            require(site[field] == value, f"{row}: {field} differs from the documented formula")

    require([site["id"] for site in sites] == sorted(ids), "Sites must be sorted by ID")
    for field in SCORES + ESTIMATES:
        require(len({site[field] for site in sites}) > 1, f"{field} must vary across sites")

    affordable = sum(
        site["estimatedCost"] <= BUDGET and site["estimatedHours"] <= CREW_HOURS
        for site in sites
    )
    total_cost = sum(site["estimatedCost"] for site in sites)
    total_hours = sum(site["estimatedHours"] for site in sites)
    require(affordable > 0, "At least one site must fit both demo limits")
    require(total_cost > BUDGET or total_hours > CREW_HOURS, "The full set fits both demo limits")

    print(
        f"PASS: {len(sites)} sites. {affordable} individually fit both limits. "
        f"Full set: ${total_cost:,.0f} and {total_hours:g} crew-hours."
    )


if __name__ == "__main__":
    try:
        validate()
    except (OSError, ValueError) as error:
        raise SystemExit(f"FAIL: {error}") from error

"""TOD Readiness scoring.

Turns the land-use breakdown of a transit catchment into a single 0-100
"TOD Readiness" score with an A-F grade, a per-component breakdown, and
plain-language recommendations for planners.

Methodology is aligned with the ITDP TOD Standard 3.0, specifically the
**MIX** principle (the one principle land-use data alone can authentically
measure), plus a light **DENSIFY** activation proxy:

  - Mixed-use balance (50%) -> MIX "Complementary Uses"
  - Developed coverage (30%) -> DENSIFY activation / non-vacant land proxy
  - Green space        (20%) -> MIX "Access to Parks" proxy

The full standard also covers Walk, Connect, Densify (FAR), etc., which need
data this tool does not yet have; the score is labelled accordingly so it
never overclaims.

All tunable parameters live as module-level constants below so the
methodology stays auditable and easy to adjust.
"""

# --- Tunable parameters -----------------------------------------------------

# Component weights (must sum to 1.0). Displayed as whole percentages.
WEIGHTS = {"mixed_use": 0.5, "developed": 0.3, "green": 0.2}

# Share of the catchment that should be commercial+residential for the
# mixed-use component to reach full "magnitude" (i.e. actually built up).
MIX_MAGNITUDE_TARGET = 60.0  # percent

# Green-space component: full marks inside the ideal band, ramping up below it
# and declining above it (too much open land near a stop = under-used).
GREEN_IDEAL_LOW = 10.0   # percent
GREEN_IDEAL_HIGH = 25.0  # percent
GREEN_UPPER_ZERO = 60.0  # percent green at which the green score reaches 0

# Grade cutoffs, checked high-to-low.
GRADE_BANDS = [(85, "A"), (70, "B"), (55, "C"), (40, "D"), (0, "F")]

# Recommendation thresholds.
IMBALANCE_TRIGGER = 0.5    # mixed-use balance below this flags single-use
HIGH_OTHER_TRIGGER = 40.0  # other% above this flags infill opportunity
LOW_GREEN_TRIGGER = 10.0   # green% below this flags park deficit
HIGH_GREEN_TRIGGER = 30.0  # green% above this flags under-utilised land
MAINTAIN_TRIGGER = 85      # score at/above this flags "maintain the mix"


# --- Component scores (each 0-100) ------------------------------------------

def _mixed_use_score(commercial, residential):
    """Reward a balanced mix of commercial + residential that is also built up."""
    cr = commercial + residential
    if cr <= 0:
        return 0.0, 0.0
    balance = 2 * min(commercial, residential) / cr      # 1.0 = equal, 0 = single-use
    magnitude = min(1.0, cr / MIX_MAGNITUDE_TARGET)      # rewards actual development
    return balance * magnitude * 100, balance


def _developed_score(other):
    """Penalise empty/water/unclassified land (DENSIFY activation proxy)."""
    return max(0.0, 100.0 - other)


def _green_score(green):
    """Plateau inside the ideal band; ramp up below, decline above."""
    if green <= 0:
        return 0.0
    if green < GREEN_IDEAL_LOW:
        return green / GREEN_IDEAL_LOW * 100
    if green <= GREEN_IDEAL_HIGH:
        return 100.0
    if green >= GREEN_UPPER_ZERO:
        return 0.0
    span = GREEN_UPPER_ZERO - GREEN_IDEAL_HIGH
    return max(0.0, 100.0 * (1 - (green - GREEN_IDEAL_HIGH) / span))


def _grade(score):
    for cutoff, letter in GRADE_BANDS:
        if score >= cutoff:
            return letter
    return GRADE_BANDS[-1][1]


# --- Recommendations --------------------------------------------------------

def _recommendations(commercial, residential, green, other, balance, score):
    recs = []

    if balance < IMBALANCE_TRIGGER:
        if residential >= commercial:
            recs.append(
                f"Catchment is {residential:.0f}% residential but only "
                f"{commercial:.0f}% commercial — under-supplied for daily-needs "
                f"retail; consider mixed-use upzoning near the stop."
            )
        else:
            recs.append(
                f"Mostly commercial ({commercial:.0f}%) with little housing "
                f"({residential:.0f}%) — add residential to support all-day "
                f"activity and cut one-way commuting."
            )

    if other > HIGH_OTHER_TRIGGER:
        recs.append(
            f"{other:.0f}% of the catchment is undeveloped or unclassified — "
            f"a strong infill opportunity within walking distance of transit."
        )

    if green < LOW_GREEN_TRIGGER:
        recs.append(
            f"Limited green/park space ({green:.0f}%) — below a walkable "
            f"park-access target; consider pocket parks."
        )
    elif green > HIGH_GREEN_TRIGGER:
        recs.append(
            f"Large green/open share ({green:.0f}%) — land near the stop may "
            f"be under-utilized for housing or jobs."
        )

    if score >= MAINTAIN_TRIGGER:
        recs.append(
            "Well-balanced, transit-supportive land use — maintain the mix as "
            "the area develops."
        )

    return recs


# --- Public API -------------------------------------------------------------

def _percent(breakdown, category):
    for stat in breakdown.get("stats", []):
        if stat.get("category") == category:
            return float(stat.get("percent", 0.0))
    return 0.0


def tod_score(breakdown):
    """Compute the TOD Readiness score from a land-use breakdown.

    Returns a dict with ``available``, ``score`` (0-100 or None), ``grade``
    (A-F or None), ``components`` (per-component sub-scores), and
    ``recommendations``. When no land-use data overlaps the catchment the
    result is marked unavailable rather than reported as a misleading zero.
    """
    unavailable = {
        "available": False,
        "score": None,
        "grade": None,
        "components": [],
        "recommendations": [],
    }

    if not breakdown or not breakdown.get("available"):
        return unavailable

    commercial = _percent(breakdown, "commercial")
    residential = _percent(breakdown, "residential")
    green = _percent(breakdown, "green")
    other = float(breakdown.get("other_percent", 0.0))

    # No land-use polygons overlap this catchment -> we cannot measure it.
    if commercial + residential + green <= 0:
        return unavailable

    mixed_use, balance = _mixed_use_score(commercial, residential)
    developed = _developed_score(other)
    green_score = _green_score(green)

    score = round(
        WEIGHTS["mixed_use"] * mixed_use
        + WEIGHTS["developed"] * developed
        + WEIGHTS["green"] * green_score
    )

    return {
        "available": True,
        "score": score,
        "grade": _grade(score),
        "components": [
            {
                "key": "mixed_use",
                "label": "Mixed-use balance",
                "weight": round(WEIGHTS["mixed_use"] * 100),
                "value": round(mixed_use),
            },
            {
                "key": "developed",
                "label": "Developed coverage",
                "weight": round(WEIGHTS["developed"] * 100),
                "value": round(developed),
            },
            {
                "key": "green",
                "label": "Green space",
                "weight": round(WEIGHTS["green"] * 100),
                "value": round(green_score),
            },
        ],
        "recommendations": _recommendations(
            commercial, residential, green, other, balance, score
        ),
    }

"""Independent decimal oracle for the three-relic example. Reads a package on stdin."""
import json
import sys
from decimal import Decimal, ROUND_FLOOR


def evaluate(package):
    config = package["config"]
    params = {row["name"]: Decimal(str(row["value"])) for row in config["ecDefinitions"] if "value" in row}
    count = params["本次出售件数"]
    single = params["普通遗物标价"] * params["回收率"] / 100
    raw = single * count
    cases = []
    for rule in config["ecRules"]:
        if rule["name"] != "回收普通遗物":
            continue
        assert rule["rounding"] == "floor" and rule["digits"] == 0
        per_unit = rule["roundAt"] == "unit"
        total = (single if per_unit else raw).to_integral_value(rounding=ROUND_FLOOR)
        amount = int(total * count if per_unit else total)
        debit = rule["inputs"][0]["stockId"]
        credit = rule["outputs"][0]["stockId"]
        values = {
            "step.1.raw.1": float(raw),
            "step.1.amount.1": amount,
            "stock." + credit: amount,
            "stock." + debit: 0,
            "wallet": amount,
            "net": amount,
        }
        cases.append({"id": "model." + rule["modelId"], "values": values})
    assert len(cases) == 2
    return {
        "type": "kapsule-economy-results",
        "version": 1,
        "revision": package["verification"]["revision"],
        "cases": cases,
    }


if __name__ == "__main__":
    print(json.dumps(evaluate(json.load(sys.stdin)), ensure_ascii=False, indent=2))

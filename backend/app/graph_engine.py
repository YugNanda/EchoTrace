"""NetworkX-based incident correlation & fraud ring detection engine."""

from __future__ import annotations

import math
from datetime import datetime
from typing import Any

import networkx as nx

from app.nlp_engine import compute_script_similarity
from app.risk_engine import normalize_bank, normalize_phone, normalize_upi


def _parse_iso(date_str: str | None) -> datetime | None:
    if not date_str:
        return None
    clean = date_str.strip().replace("Z", "+00:00")
    for fmt in (None, "%Y-%m-%d"):
        try:
            if fmt is None:
                return datetime.fromisoformat(clean)
            return datetime.strptime(clean, fmt)
        except ValueError:
            continue
    return None


def compute_pair_similarity(a: dict[str, Any], b: dict[str, Any]) -> dict[str, Any]:
    """Compare two incidents across shared indicators, script overlap, MO tags, and time."""
    score = 0
    reasons: list[str] = []
    shared_indicators: list[dict[str, str]] = []

    phone_a = normalize_phone(a.get("phoneReported"))
    phone_b = normalize_phone(b.get("phoneReported"))
    if phone_a and phone_b and phone_a == phone_b:
        score += 46
        reasons.append(f"Shared caller phone (+91 ••••••{phone_a[-4:]})")
        shared_indicators.append({"type": "PHONE", "value": phone_a})

    upi_a = normalize_upi(a.get("suspectUpiId"))
    upi_b = normalize_upi(b.get("suspectUpiId"))
    if upi_a and upi_b and upi_a == upi_b:
        score += 50
        reasons.append(f"Shared mule UPI ID ({upi_a})")
        shared_indicators.append({"type": "UPI_ID", "value": upi_a})

    bank_a = normalize_bank(a.get("suspectBankAccount"))
    bank_b = normalize_bank(b.get("suspectBankAccount"))
    if bank_a and bank_b and bank_a == bank_b:
        score += 48
        reasons.append(f"Shared bank account (••••{bank_a[-4:]})")
        shared_indicators.append({"type": "BANK_ACCOUNT", "value": bank_a})

    hash_a = (a.get("audioHash") or "").strip()
    hash_b = (b.get("audioHash") or "").strip()
    if hash_a and hash_b and hash_a == hash_b:
        score += 44
        reasons.append("Identical audio evidence SHA-256 hash")
        shared_indicators.append({"type": "AUDIO_HASH", "value": hash_a[:12]})

    ev_a = set(a.get("evidenceIds") or [])
    ev_b = set(b.get("evidenceIds") or [])
    shared_ev = sorted(ev_a & ev_b)
    if shared_ev:
        score += 36
        reasons.append(f"Shared evidence artifact ({', '.join(shared_ev[:2])})")
        for ev_id in shared_ev[:2]:
            shared_indicators.append({"type": "EVIDENCE", "value": ev_id})

    tags_a = set(a.get("modusOperandiTags") or [])
    tags_b = set(b.get("modusOperandiTags") or [])
    shared_tags = sorted(tags_a & tags_b)
    if len(shared_tags) >= 2:
        pts = min(28, len(shared_tags) * 8)
        score += pts
        reasons.append(f"Shared MO tactics ({', '.join(shared_tags[:3])})")
        for tag in shared_tags[:2]:
            shared_indicators.append({"type": "PATTERN", "value": tag})
    elif a.get("category") and a.get("category") == b.get("category"):
        score += 14
        reasons.append(f"Same fraud category ({a['category']})")

    text_a = f"{a.get('description', '')} {a.get('transcriptSnapshot', '')}"
    text_b = f"{b.get('description', '')} {b.get('transcriptSnapshot', '')}"
    tx_sim = compute_script_similarity(text_a, text_b)
    if tx_sim >= 0.22:
        pts = min(38, int(round(tx_sim * 55)))
        score += pts
        reasons.append(f"Scam script similarity ({int(round(tx_sim * 100))}%)")

    dt_a = _parse_iso(a.get("incidentDate"))
    dt_b = _parse_iso(b.get("incidentDate"))
    if score >= 20 and dt_a and dt_b:
        diff_hours = abs((dt_a - dt_b).total_seconds()) / 3600.0
        if diff_hours <= 72:
            score += 8
            reasons.append(f"Temporal proximity ({max(1, int(round(diff_hours)))}h window)")

    similarity_score = min(100, int(score))
    if similarity_score >= 75:
        strength = "CONFIRMED"
    elif similarity_score >= 48:
        strength = "STRONG"
    elif similarity_score >= 28:
        strength = "MODERATE"
    elif similarity_score >= 18 and reasons:
        strength = "WEAK"
    else:
        strength = None

    return {
        "incidentA": a["id"],
        "incidentB": b["id"],
        "similarityScore": similarity_score,
        "scriptSimilarityPct": int(round(tx_sim * 100)),
        "strength": strength,
        "reasons": reasons,
        "sharedIndicators": shared_indicators,
    }


def build_correlation_graph(incidents: list[dict[str, Any]]) -> dict[str, Any]:
    """Construct a NetworkX bipartite + similarity graph and detect fraud rings."""
    entity_graph = nx.Graph()  # Incidents <-> shared indicators
    case_graph = nx.Graph()  # Incident <-> incident weighted links

    pair_links: list[dict[str, Any]] = []
    indicator_counts: dict[str, set[str]] = {}

    for inc in incidents:
        inc_id = inc["id"]
        case_graph.add_node(inc_id)
        entity_graph.add_node(
            inc_id,
            kind="case",
            label=inc_id,
            sublabel=f"{inc.get('priority', 'Medium')} · {inc.get('maskedRegion', 'IN')}",
            detail=(
                f"{inc.get('category', 'Unknown')} — ₹{int(inc.get('amountINR', 0)):,}. "
                f"Impersonated: {inc.get('impersonatedIdentity', 'Unknown')}."
            ),
            amountINR=int(inc.get("amountINR", 0)),
            priority=inc.get("priority", "Medium"),
            category=inc.get("category", ""),
        )

        # Register candidate indicator nodes
        candidates: list[tuple[str, str, str, str]] = []
        norm_phone = normalize_phone(inc.get("phoneReported"))
        if norm_phone:
            candidates.append((f"PHONE:{norm_phone}", "number", f"+91 ••••{norm_phone[-4:]}", "Reported Phone"))
        norm_upi = normalize_upi(inc.get("suspectUpiId"))
        if norm_upi:
            candidates.append((f"UPI:{norm_upi}", "upi", norm_upi, "Mule UPI VPA"))
        norm_bank = normalize_bank(inc.get("suspectBankAccount"))
        if norm_bank:
            candidates.append((f"BANK:{norm_bank}", "bank", f"A/C ••{norm_bank[-4:]}", "Suspect Account"))
        for ev_id in inc.get("evidenceIds") or []:
            candidates.append((f"EV:{ev_id}", "evidence", ev_id, "Evidence Artifact"))
        for tag in (inc.get("modusOperandiTags") or [])[:3]:
            nice = tag.replace("_", " ").title()
            candidates.append((f"MO:{tag}", "pattern", nice[:18], "MO Pattern"))

        for node_id, kind, label, sublabel in candidates:
            indicator_counts.setdefault(node_id, set()).add(inc_id)
            if not entity_graph.has_node(node_id):
                entity_graph.add_node(
                    node_id,
                    kind=kind,
                    label=label,
                    sublabel=sublabel,
                    detail=f"Shared {sublabel} indicator correlating reported incidents.",
                )
            entity_graph.add_edge(inc_id, node_id, relation=sublabel)

    # Prune indicator nodes linked to only 1 incident to keep the graph super legible
    singleton_indicators = [
        node_id for node_id, cases in indicator_counts.items() if len(cases) < 2
    ]
    entity_graph.remove_nodes_from(singleton_indicators)

    # Pairwise similarity edges
    for i in range(len(incidents)):
        for j in range(i + 1, len(incidents)):
            link = compute_pair_similarity(incidents[i], incidents[j])
            if link["strength"]:
                pair_links.append(link)
                if link["strength"] in ("STRONG", "CONFIRMED"):
                    case_graph.add_edge(
                        link["incidentA"],
                        link["incidentB"],
                        weight=link["similarityScore"],
                        strength=link["strength"],
                    )

    pair_links.sort(key=lambda x: x["similarityScore"], reverse=True)

    # Fraud ring detection via NetworkX connected components
    clusters: list[dict[str, Any]] = []
    case_to_cluster: dict[str, str] = {}
    ring_index = 1
    components = sorted(nx.connected_components(case_graph), key=len, reverse=True)
    for comp in components:
        if len(comp) < 2:
            continue
        cluster_id = f"RING-{ring_index:03d}"
        ring_index += 1
        member_ids = sorted(comp)
        total_loss = sum(
            int(next((x.get("amountINR", 0) for x in incidents if x["id"] == cid), 0))
            for cid in member_ids
        )
        categories = sorted({
            str(next((x.get("category", "") for x in incidents if x["id"] == cid), ""))
            for cid in member_ids
        } - {""})
        for cid in member_ids:
            case_to_cluster[cid] = cluster_id
        clusters.append({
            "clusterId": cluster_id,
            "caseIds": member_ids,
            "caseCount": len(member_ids),
            "totalExposureINR": total_loss,
            "categories": categories,
            "riskLevel": "Critical" if total_loss >= 400000 or len(member_ids) >= 3 else "High",
        })

    # Compute centrality metrics on the pruned correlation graph
    degree_cent = nx.degree_centrality(entity_graph) if entity_graph.number_of_nodes() > 1 else {}
    between_cent = (
        nx.betweenness_centrality(entity_graph) if entity_graph.number_of_nodes() > 2 else {}
    )

    hub_indicators = []
    for node_id, data in entity_graph.nodes(data=True):
        if data.get("kind") == "case":
            continue
        deg = entity_graph.degree(node_id)
        hub_indicators.append({
            "id": node_id,
            "kind": data.get("kind"),
            "label": data.get("label"),
            "sublabel": data.get("sublabel"),
            "linkedCaseCount": deg,
            "degreeCentrality": round(degree_cent.get(node_id, 0.0), 3),
            "betweennessCentrality": round(between_cent.get(node_id, 0.0), 3),
        })
    hub_indicators.sort(key=lambda h: (h["linkedCaseCount"], h["degreeCentrality"]), reverse=True)

    # Compute clean layered SVG coordinates (width=760, height=340)
    case_nodes = [n for n, d in entity_graph.nodes(data=True) if d.get("kind") == "case"]
    ind_nodes = [n for n, d in entity_graph.nodes(data=True) if d.get("kind") != "case"]
    # Sort indicators by type so related ones sit nicely
    ind_nodes.sort(key=lambda n: (entity_graph.nodes[n].get("kind", ""), n))

    positions: dict[str, tuple[float, float]] = {}
    width, height = 760.0, 360.0

    # Place cases in left column and right column if >4, or top/bottom gracefully
    if len(ind_nodes) == 0:
        cols = max(1, math.ceil(math.sqrt(max(1, len(case_nodes)))))
        for idx, cid in enumerate(sorted(case_nodes)):
            r, c = divmod(idx, cols)
            x = 130.0 + c * (width - 260.0) / max(1, cols - 1) if cols > 1 else width / 2
            y = 85.0 + r * 95.0
            positions[cid] = (round(x, 1), round(y, 1))
    else:
        sorted_cases = sorted(case_nodes)
        mid = math.ceil(len(sorted_cases) / 2)
        left_cases = sorted_cases[:mid]
        right_cases = sorted_cases[mid:]

        for idx, cid in enumerate(left_cases):
            step = (height - 100.0) / max(1, len(left_cases) - 1) if len(left_cases) > 1 else 0
            y = 50.0 + idx * step if len(left_cases) > 1 else height / 2
            positions[cid] = (118.0, round(y, 1))

        for idx, cid in enumerate(right_cases):
            step = (height - 100.0) / max(1, len(right_cases) - 1) if len(right_cases) > 1 else 0
            y = 50.0 + idx * step if len(right_cases) > 1 else height / 2
            positions[cid] = (642.0, round(y, 1))

        # Place shared indicators down the middle column(s)
        max_per_col = 5
        if len(ind_nodes) <= max_per_col:
            for idx, nid in enumerate(ind_nodes):
                step = (height - 96.0) / max(1, len(ind_nodes) - 1) if len(ind_nodes) > 1 else 0
                y = 48.0 + idx * step if len(ind_nodes) > 1 else height / 2
                positions[nid] = (380.0, round(y, 1))
        else:
            half = math.ceil(len(ind_nodes) / 2)
            for idx, nid in enumerate(ind_nodes[:half]):
                step = (height - 96.0) / max(1, half - 1) if half > 1 else 0
                y = 48.0 + idx * step if half > 1 else height / 2
                positions[nid] = (305.0, round(y, 1))
            rem = len(ind_nodes) - half
            for idx, nid in enumerate(ind_nodes[half:]):
                step = (height - 96.0) / max(1, rem - 1) if rem > 1 else 0
                y = 48.0 + idx * step if rem > 1 else height / 2
                positions[nid] = (455.0, round(y, 1))

    nodes_out = []
    for node_id, data in entity_graph.nodes(data=True):
        x, y = positions.get(node_id, (380.0, 180.0))
        detail = data.get("detail", "")
        if data.get("kind") == "case" and node_id in case_to_cluster:
            detail = f"{detail} Assigned cluster: {case_to_cluster[node_id]}."
        nodes_out.append({
            "id": node_id,
            "label": data.get("label", node_id),
            "sublabel": data.get("sublabel", ""),
            "kind": data.get("kind", "case"),
            "clusterId": case_to_cluster.get(node_id),
            "x": x,
            "y": y,
            "degree": entity_graph.degree(node_id),
            "centrality": round(degree_cent.get(node_id, 0.0), 3),
            "detail": detail,
        })

    edges_out = [
        {
            "from": u,
            "to": v,
            "relation": data.get("relation", "Shared indicator"),
        }
        for u, v, data in entity_graph.edges(data=True)
    ]

    return {
        "nodes": nodes_out,
        "edges": edges_out,
        "clusters": clusters,
        "caseToCluster": case_to_cluster,
        "similarPairs": pair_links,
        "hubIndicators": hub_indicators[:8],
        "stats": {
            "totalCases": len(incidents),
            "sharedIndicatorNodes": len(ind_nodes),
            "graphEdges": len(edges_out),
            "fraudRingsDetected": len(clusters),
            "strongLinks": sum(1 for p in pair_links if p["strength"] in ("STRONG", "CONFIRMED")),
            "engine": f"NetworkX {nx.__version__}",
        },
    }

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Affiche la performance du bot en temps reel.
Lance avec : python voir_performance.py
"""

import json, os
from pathlib import Path

CAPITAL_INITIAL  = 1000.0
FICHIER_PORTFOLIO = 'portfolio.json'

VERT    = '\033[92m'
ROUGE   = '\033[91m'
JAUNE   = '\033[93m'
CYAN    = '\033[96m'
GRIS    = '\033[90m'
RESET   = '\033[0m'
GRAS    = '\033[1m'

def signe(n): return '+' if n >= 0 else ''
def couleur(n): return VERT if n >= 0 else ROUGE

def afficher():
    if not Path(FICHIER_PORTFOLIO).exists():
        print(f"{ROUGE}Fichier portfolio.json introuvable. Lance d'abord agent.py.{RESET}")
        return

    with open(FICHIER_PORTFOLIO, 'r', encoding='utf-8') as f:
        p = json.load(f)

    stats = p['stats']
    usdt  = p['usdt']
    pnl   = stats['pnl_total']
    nt    = stats['nb_trades_completes']
    ng    = stats['nb_gagnants']
    np_   = nt - ng
    wr    = (ng / nt * 100) if nt > 0 else 0.0
    pct   = pnl / CAPITAL_INITIAL * 100
    c     = couleur(pnl)

    # Calcul capital total (positions valorisees au prix d'entree)
    cap_positions = sum(pos['montant_investi'] for pos in p['positions'].values())
    cap_total     = usdt + cap_positions

    print(f"\n{GRAS}{'=' * 52}{RESET}")
    print(f"{GRAS}  PERFORMANCE DE L'AGENT{RESET}")
    print(f"{'=' * 52}")

    print(f"\n  {GRAS}Capital{RESET}")
    print(f"  Initial   : {CAPITAL_INITIAL:.2f} USDT")
    print(f"  Actuel    : {cap_total:.2f} USDT")
    print(f"  USDT libre: {usdt:.2f} USDT")
    print(f"  P&L total : {c}{GRAS}{signe(pnl)}{pnl:.2f} USDT ({signe(pct)}{pct:.2f}%){RESET}")

    print(f"\n  {GRAS}Statistiques{RESET}")
    print(f"  Trades termines : {nt}")
    print(f"  Gagnants : {VERT}{ng}{RESET}  ({wr:.0f}%)")
    print(f"  Perdants : {ROUGE}{np_}{RESET}  ({100-wr:.0f}%)")
    print(f"  Scans effectues : {stats.get('nb_scans', 0)}")

    print(f"\n  {GRAS}Positions ouvertes ({len(p['positions'])}){RESET}")
    if p['positions']:
        for paire, pos in p['positions'].items():
            montant = pos['montant_investi']
            entree  = pos['prix_entree']
            print(f"  {CYAN}{paire}{RESET}")
            print(f"    Entre le   : {pos['timestamp']}")
            print(f"    Prix entree: {entree:,.2f} USDT")
            print(f"    Investi    : {montant:.2f} USDT")
            print(f"    Quantite   : {pos['quantite']:.6f}")
    else:
        print(f"  {GRIS}Aucune position ouverte.{RESET}")

    print(f"\n  {GRAS}Historique des trades{RESET}")
    trades = [t for t in p['trades'] if t['action'] == 'VENTE']
    if trades:
        for t in trades[-10:]:   # 10 derniers
            pnl_t   = t.get('pnl', 0)
            pnl_pct = t.get('pnl_pct', 0)
            c2      = couleur(pnl_t)
            s       = signe(pnl_t)
            print(f"  [{t['timestamp']}] {t['paire']:12s} "
                  f"{c2}{s}{pnl_t:+.2f} USDT ({s}{pnl_pct:.1f}%){RESET}")
    else:
        print(f"  {GRIS}Aucun trade termine pour l'instant.{RESET}")

    print(f"\n{'=' * 52}\n")

if __name__ == '__main__':
    afficher()

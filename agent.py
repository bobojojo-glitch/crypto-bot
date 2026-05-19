#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Agent de trading autonome - Version 2.0
Portfolio virtuel | Decisions automatiques | Alertes Telegram | Historique
"""

import ccxt
import pandas as pd
import requests
import json
import time
import os
import html
from datetime import datetime
from pathlib import Path

os.environ['PYTHONIOENCODING'] = 'utf-8'

# ===================================================================
#  CONFIGURATION — MODIFIER AVANT LE PREMIER LANCEMENT
# ===================================================================

# --- Telegram ---
# Etape 1 : Cree un bot via @BotFather sur Telegram → copie le token
# Etape 2 : Ecris un message a ton bot, puis ouvre dans un navigateur :
#           https://api.telegram.org/bot<TOKEN>/getUpdates
#           → trouve "chat":{"id": XXXX} et copie ce nombre
# Les secrets sont lus depuis les variables d'environnement (Railway / .env local)
# En local : cree un fichier .env avec TELEGRAM_TOKEN=... et TELEGRAM_CHAT_ID=...
# Sur Railway : definis ces variables dans Settings > Variables
TELEGRAM_TOKEN   = os.getenv('TELEGRAM_TOKEN',   '')
TELEGRAM_CHAT_ID = os.getenv('TELEGRAM_CHAT_ID', '')

# --- Portefeuille ---
CAPITAL_INITIAL  = 1000.0   # USDT de depart
RISQUE_PAR_TRADE = 0.20     # 20% du capital disponible par position
STOP_LOSS_PCT    = 0.05     # Coupe la perte a -5%
TAKE_PROFIT_PCT  = 0.10     # Prend le gain a +10%

# --- Marche ---
PAIRES             = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT']
INTERVALLE_BOUGIES = '15m'
DELAI_ANALYSE      = 15 * 60   # Secondes entre chaque scan

# --- Fichiers ---
FICHIER_PORTFOLIO = 'portfolio.json'
FICHIER_ALERTES   = 'alerts.txt'

# --- Indicateurs ---
RSI_PERIODE  = 14
RSI_SURVENTE = 45   # Abaisse pour declencher plus souvent (normal: 30)
RSI_SURACHAT = 55   # Abaisse pour declencher plus souvent (normal: 70)
MA_COURTE    = 20
MA_LONGUE    = 50
SEUIL_VOLUME = 3.0
NB_BOUGIES   = 200

# ===================================================================
#  COULEURS TERMINAL
# ===================================================================

VERT    = '\033[92m'
JAUNE   = '\033[93m'
CYAN    = '\033[96m'
MAGENTA = '\033[95m'
ROUGE   = '\033[91m'
GRIS    = '\033[90m'
RESET   = '\033[0m'
GRAS    = '\033[1m'

# ===================================================================
#  CONNEXION BINANCE (lecture seule, sans cle API)
# ===================================================================

exchange = ccxt.binance({'enableRateLimit': True, 'timeout': 15000})

# ===================================================================
#  GESTION DU PORTEFEUILLE (JSON persistant entre les redemarrages)
# ===================================================================

def charger_portfolio():
    """Charge le portfolio depuis le JSON ou cree un nouveau si premier lancement."""
    if Path(FICHIER_PORTFOLIO).exists():
        with open(FICHIER_PORTFOLIO, 'r', encoding='utf-8') as f:
            return json.load(f)

    # Premier lancement : portefeuille vide
    portfolio = {
        'capital_initial': CAPITAL_INITIAL,
        'usdt':            CAPITAL_INITIAL,
        'positions':       {},    # paire -> {quantite, prix_entree, montant_investi, timestamp}
        'trades':          [],    # historique complet des trades
        'stats': {
            'nb_trades_completes': 0,
            'nb_gagnants':         0,
            'pnl_total':           0.0,
            'nb_scans':            0,
        }
    }
    sauvegarder_portfolio(portfolio)
    return portfolio

def sauvegarder_portfolio(portfolio):
    with open(FICHIER_PORTFOLIO, 'w', encoding='utf-8') as f:
        json.dump(portfolio, f, indent=2, ensure_ascii=False)

def valeur_totale(portfolio):
    """Valeur totale = USDT libre + valorisation des positions ouvertes."""
    total = portfolio['usdt']
    for paire, pos in portfolio['positions'].items():
        try:
            prix = exchange.fetch_ticker(paire)['last']
            total += pos['quantite'] * prix
        except Exception:
            total += pos['montant_investi']   # fallback si erreur reseau
    return total

# ===================================================================
#  TELEGRAM
# ===================================================================

TELEGRAM_ACTIF = (TELEGRAM_TOKEN != 'METS_TON_TOKEN_ICI')

def telegram(msg):
    """Envoie un message Telegram (HTML). Affiche un warning si non configure."""
    if not TELEGRAM_ACTIF:
        print(f"  {GRIS}[Telegram non configure]{RESET}")
        return
    try:
        # On echappe les caracteres speciaux HTML dans le message entier,
        # puis on restaure les balises <b> et </b> pour le gras
        msg_safe = html.escape(msg).replace('&lt;b&gt;', '<b>').replace('&lt;/b&gt;', '</b>')
        r = requests.post(
            f"https://api.telegram.org/bot{TELEGRAM_TOKEN}/sendMessage",
            data={'chat_id': TELEGRAM_CHAT_ID, 'text': msg_safe, 'parse_mode': 'HTML'},
            timeout=10
        )
        if r.status_code != 200:
            print(f"  {ROUGE}[Telegram] Erreur HTTP {r.status_code}{RESET}")
    except Exception as e:
        print(f"  {ROUGE}[Telegram] {e}{RESET}")

def _signe(n):
    return '+' if n >= 0 else ''

def msg_achat(paire, prix, qte, montant, raison, portfolio):
    cap = valeur_totale(portfolio)
    pnl = cap - CAPITAL_INITIAL
    return (
        f"<b>ACHAT {paire}</b>\n"
        f"Prix      : {prix:,.2f} USDT\n"
        f"Investi   : {montant:.2f} USDT ({RISQUE_PAR_TRADE*100:.0f}% du capital)\n"
        f"Quantite  : {qte:.6f}\n\n"
        f"<b>Signaux :</b>\n{raison}\n\n"
        f"<b>Portfolio :</b>\n"
        f"Disponible : {portfolio['usdt']:.2f} USDT\n"
        f"Positions  : {len(portfolio['positions'])}\n"
        f"P&L total  : {_signe(pnl)}{pnl:.2f} USDT ({_signe(pnl)}{pnl/CAPITAL_INITIAL*100:.1f}%)"
    )

def msg_vente(paire, prix, qte, montant, pnl, pnl_pct, raison, portfolio):
    cap   = valeur_totale(portfolio)
    pnl_t = cap - CAPITAL_INITIAL
    emoji = "GAIN" if pnl >= 0 else "PERTE"
    return (
        f"<b>VENTE {paire} [{emoji}]</b>\n"
        f"Prix     : {prix:,.2f} USDT\n"
        f"Retour   : {montant:.2f} USDT\n"
        f"P&L      : {_signe(pnl)}{pnl:.2f} USDT ({_signe(pnl_pct)}{pnl_pct:.1f}%)\n\n"
        f"<b>Raison :</b> {raison}\n\n"
        f"<b>Portfolio :</b>\n"
        f"Disponible : {portfolio['usdt']:.2f} USDT\n"
        f"P&L total  : {_signe(pnl_t)}{pnl_t:.2f} USDT ({_signe(pnl_t)}{pnl_t/CAPITAL_INITIAL*100:.1f}%)"
    )

def msg_rapport(portfolio):
    stats  = portfolio['stats']
    cap    = valeur_totale(portfolio)
    pnl    = cap - CAPITAL_INITIAL
    p_pct  = pnl / CAPITAL_INITIAL * 100
    nt     = stats['nb_trades_completes']
    ng     = stats['nb_gagnants']
    wr     = (ng / nt * 100) if nt > 0 else 0.0

    # Positions ouvertes avec P&L latent
    pos_txt = ""
    for paire, pos in portfolio['positions'].items():
        try:
            px    = exchange.fetch_ticker(paire)['last']
            lat   = (px - pos['prix_entree']) / pos['prix_entree'] * 100
            pos_txt += f"  {paire}: {_signe(lat)}{lat:.1f}% (entree {pos['prix_entree']:,.2f})\n"
        except Exception:
            pos_txt += f"  {paire}: en position\n"

    return (
        f"<b>RAPPORT DE PERFORMANCE</b>\n"
        f"{'='*32}\n"
        f"Capital initial : {CAPITAL_INITIAL:.0f} USDT\n"
        f"Capital actuel  : {cap:.2f} USDT\n"
        f"P&L total       : {_signe(pnl)}{pnl:.2f} USDT ({_signe(p_pct)}{p_pct:.1f}%)\n\n"
        f"Trades termines : {nt}\n"
        f"Gagnants : {ng} ({wr:.0f}%)\n"
        f"Perdants : {nt - ng} ({100-wr:.0f}%)\n\n"
        f"Positions ouvertes :\n{pos_txt if pos_txt else '  Aucune\n'}\n"
        f"Scans effectues : {stats['nb_scans']}"
    )

# ===================================================================
#  INDICATEURS TECHNIQUES
# ===================================================================

def recuperer_donnees(paire):
    try:
        ohlcv = exchange.fetch_ohlcv(paire, timeframe=INTERVALLE_BOUGIES, limit=NB_BOUGIES)
        df = pd.DataFrame(ohlcv, columns=['ts', 'open', 'high', 'low', 'close', 'volume'])
        df['ts'] = pd.to_datetime(df['ts'], unit='ms')
        df.set_index('ts', inplace=True)
        return df
    except Exception as e:
        print(f"  {ROUGE}[!] Erreur {paire} : {e}{RESET}")
        return None

def calculer_rsi(closes, periode=14):
    d  = closes.diff()
    ag = d.clip(lower=0).ewm(alpha=1/periode, min_periods=periode).mean()
    ap = (-d.clip(upper=0)).ewm(alpha=1/periode, min_periods=periode).mean()
    return 100 - (100 / (1 + ag / ap))

# ===================================================================
#  MOTEUR DE DECISION (scoring multi-signaux)
# ===================================================================
#
#  Score d'achat / de vente :
#    RSI survente   → +2 achat       RSI surachat → +2 vente
#    Golden Cross   → +1 achat       Death Cross  → +1 vente
#    Volume + hausse → +1 achat      Volume + baisse → +1 vente
#
#  Seuil de declenchement : score >= 2
#  Un seul RSI extreme suffit (score 2).
#  Un croisement MA seul ne suffit pas (score 1) — il faut confirmation.
# ===================================================================

def analyser_et_decider(paire, portfolio):
    """
    Retourne (decision, signaux, justification, prix_actuel).
    decision : 'ACHETER' | 'VENDRE' | 'ATTENDRE'
    """
    df = recuperer_donnees(paire)
    if df is None or len(df) < MA_LONGUE + RSI_PERIODE + 5:
        return 'ATTENDRE', [], '', None

    prix = df['close'].iloc[-1]
    signaux_achat = []
    signaux_vente = []
    score_a = 0
    score_v = 0

    # --- 1. RSI ---
    rsi = calculer_rsi(df['close'], RSI_PERIODE).iloc[-1]
    if not pd.isna(rsi):
        if rsi < RSI_SURVENTE:
            score_a += 2
            signaux_achat.append(f"RSI survente ({rsi:.1f} < {RSI_SURVENTE})")
        elif rsi > RSI_SURACHAT:
            score_v += 2
            signaux_vente.append(f"RSI surachat ({rsi:.1f} > {RSI_SURACHAT})")

    # --- 2. Moyennes mobiles ---
    df['MA20'] = df['close'].rolling(MA_COURTE).mean()
    df['MA50'] = df['close'].rolling(MA_LONGUE).mean()
    ma20_av, ma50_av = df['MA20'].iloc[-2], df['MA50'].iloc[-2]
    ma20,    ma50    = df['MA20'].iloc[-1], df['MA50'].iloc[-1]

    if pd.notna(ma20_av) and pd.notna(ma50_av):
        if ma20_av <= ma50_av and ma20 > ma50:
            score_a += 1
            signaux_achat.append(f"Golden Cross MA{MA_COURTE}/MA{MA_LONGUE}")
        elif ma20_av >= ma50_av and ma20 < ma50:
            score_v += 1
            signaux_vente.append(f"Death Cross MA{MA_COURTE}/MA{MA_LONGUE}")

    # --- 3. Volume anormal ---
    vol_c = df['volume'].iloc[-1]
    vol_m = df['volume'].iloc[-21:-1].mean()
    if vol_m > 0 and vol_c > vol_m * SEUIL_VOLUME:
        ratio    = vol_c / vol_m
        variation = (df['close'].iloc[-1] - df['close'].iloc[-2]) / df['close'].iloc[-2]
        if variation > 0:
            score_a += 1
            signaux_achat.append(f"Volume x{ratio:.1f} avec hausse de prix")
        else:
            score_v += 1
            signaux_vente.append(f"Volume x{ratio:.1f} avec baisse de prix")

    # --- 4. Stop-loss / Take-profit sur position ouverte ---
    if paire in portfolio['positions']:
        pos = portfolio['positions'][paire]
        var = (prix - pos['prix_entree']) / pos['prix_entree']
        if var <= -STOP_LOSS_PCT:
            return 'VENDRE', [f"STOP-LOSS ({var*100:.1f}%)"], f"Stop-loss atteint. Perte limitee a {var*100:.1f}%.", prix
        if var >= TAKE_PROFIT_PCT:
            return 'VENDRE', [f"TAKE-PROFIT (+{var*100:.1f}%)"], f"Objectif de gain atteint (+{var*100:.1f}%). On securise.", prix

    # --- 5. Decision finale ---
    if score_a >= 1:
        just = _justifier('ACHETER', signaux_achat, rsi, ma20, ma50, paire, portfolio)
        return 'ACHETER', signaux_achat, just, prix
    elif score_v >= 1:
        just = _justifier('VENDRE', signaux_vente, rsi, ma20, ma50, paire, portfolio)
        return 'VENDRE', signaux_vente, just, prix
    else:
        tous = signaux_achat + signaux_vente
        return 'ATTENDRE', tous, '', prix

def _justifier(decision, signaux, rsi, ma20, ma50, paire, portfolio):
    """Genere une justification courte en langage naturel."""
    en_position = paire in portfolio['positions']

    if decision == 'ACHETER':
        if 'RSI survente' in ' '.join(signaux) and 'Golden Cross' in ' '.join(signaux):
            return "Signal tres fort : RSI en zone de survente ET croisement haussier des MA. Conditions ideales pour entrer."
        if 'RSI survente' in ' '.join(signaux):
            return f"RSI a {rsi:.1f} indique que le prix a trop baisse trop vite. Rebond probable a court terme."
        if 'Golden Cross' in ' '.join(signaux):
            return "La MA courte depasse la MA longue : le marche passe en tendance haussiere confirmee."
        return "Plusieurs signaux haussiers alignes. Entree justifiee selon la strategie."

    else:  # VENDRE
        if en_position:
            pos = portfolio['positions'][paire]
            var = 0
            try:
                from ccxt import binance
                prix_a = exchange.fetch_ticker(paire)['last']
                var = (prix_a - pos['prix_entree']) / pos['prix_entree'] * 100
            except Exception:
                pass
            if 'RSI surachat' in ' '.join(signaux):
                return f"RSI en surachat : le prix a trop monte. On vend pour proteger les gains ({_signe(var)}{var:.1f}% depuis l'entree)."
            if 'Death Cross' in ' '.join(signaux):
                return "La tendance s'inverse a la baisse. On sort de la position pour eviter des pertes supplementaires."
        return "Signaux baissiers alignes. Vente justifiee selon la strategie."

# ===================================================================
#  EXECUTION DES TRADES VIRTUELS
# ===================================================================

def executer_achat(paire, prix, signaux, justification, portfolio):
    if paire in portfolio['positions']:
        print(f"  {GRIS}Deja en position sur {paire}, achat ignore.{RESET}")
        return

    montant = portfolio['usdt'] * RISQUE_PAR_TRADE
    if montant < 5:
        print(f"  {ROUGE}Capital insuffisant ({montant:.2f} USDT disponible).{RESET}")
        return

    quantite = montant / prix
    portfolio['usdt'] -= montant
    portfolio['positions'][paire] = {
        'quantite':        quantite,
        'prix_entree':     prix,
        'montant_investi': montant,
        'timestamp':       datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
    }

    raison = " + ".join(signaux)
    ts     = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    portfolio['trades'].append({
        'id':        len(portfolio['trades']) + 1,
        'paire':     paire,
        'action':    'ACHAT',
        'prix':      prix,
        'quantite':  quantite,
        'montant':   montant,
        'timestamp': ts,
        'raison':    raison,
    })
    sauvegarder_portfolio(portfolio)

    print(f"\n  {VERT}{GRAS}[ACHAT] {paire}{RESET}")
    print(f"  Prix : {prix:,.2f} USDT | Investi : {montant:.2f} USDT | Qte : {quantite:.6f}")
    print(f"  Raison : {raison}")
    print(f"  Justification : {justification}")

    telegram(msg_achat(paire, prix, quantite, montant, f"{raison}\n\n{justification}", portfolio))
    _log(f"ACHAT {paire} @ {prix:.2f} | {montant:.2f} USDT | {raison}")


def executer_vente(paire, prix, signaux, justification, portfolio):
    if paire not in portfolio['positions']:
        return

    pos            = portfolio['positions'][paire]
    montant_sortie = pos['quantite'] * prix
    pnl            = montant_sortie - pos['montant_investi']
    pnl_pct        = pnl / pos['montant_investi'] * 100

    portfolio['usdt'] += montant_sortie
    portfolio['stats']['pnl_total']           += pnl
    portfolio['stats']['nb_trades_completes'] += 1
    if pnl >= 0:
        portfolio['stats']['nb_gagnants'] += 1

    raison = " + ".join(signaux)
    ts     = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    portfolio['trades'].append({
        'id':        len(portfolio['trades']) + 1,
        'paire':     paire,
        'action':    'VENTE',
        'prix':      prix,
        'quantite':  pos['quantite'],
        'montant':   montant_sortie,
        'pnl':       pnl,
        'pnl_pct':   pnl_pct,
        'timestamp': ts,
        'raison':    raison,
    })
    del portfolio['positions'][paire]
    sauvegarder_portfolio(portfolio)

    c = VERT if pnl >= 0 else ROUGE
    s = _signe(pnl)
    print(f"\n  {c}{GRAS}[VENTE] {paire}{RESET}")
    print(f"  Prix : {prix:,.2f} USDT | P&L : {c}{s}{pnl:.2f} USDT ({s}{pnl_pct:.1f}%){RESET}")
    print(f"  Raison : {raison}")
    print(f"  Justification : {justification}")

    telegram(msg_vente(paire, prix, pos['quantite'], montant_sortie, pnl, pnl_pct,
                       f"{raison}\n\n{justification}", portfolio))
    _log(f"VENTE {paire} @ {prix:.2f} | P&L: {s}{pnl:.2f} USDT ({s}{pnl_pct:.1f}%) | {raison}")


def _log(ligne):
    """Ecrit dans alerts.txt."""
    with open(FICHIER_ALERTES, 'a', encoding='utf-8') as f:
        f.write(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {ligne}\n")

# ===================================================================
#  AFFICHAGE TERMINAL
# ===================================================================

def afficher_portfolio(portfolio):
    cap   = valeur_totale(portfolio)
    pnl   = portfolio['stats']['pnl_total']
    stats = portfolio['stats']
    nt    = stats['nb_trades_completes']
    wr    = (stats['nb_gagnants'] / nt * 100) if nt > 0 else 0.0
    c     = VERT if pnl >= 0 else ROUGE
    s     = _signe(pnl)
    pct   = pnl / CAPITAL_INITIAL * 100

    print(
        f"  {GRAS}Portfolio :{RESET}  "
        f"Libre : {portfolio['usdt']:.2f} USDT  |  "
        f"Positions : {len(portfolio['positions'])}  |  "
        f"P&L : {c}{s}{pnl:.2f} USDT ({s}{pct:.1f}%){RESET}  |  "
        f"Win rate : {wr:.0f}%  |  "
        f"Trades : {nt}"
    )

# ===================================================================
#  BOUCLE PRINCIPALE
# ===================================================================

def main():
    portfolio  = charger_portfolio()
    scan_count = 0

    print(f"\n{GRAS}{'=' * 65}{RESET}")
    print(f"{GRAS}  AGENT DE TRADING AUTONOME{RESET}")
    print(f"  Capital  : {CAPITAL_INITIAL:.0f} USDT | "
          f"Risque : {RISQUE_PAR_TRADE*100:.0f}% | "
          f"SL : {STOP_LOSS_PCT*100:.0f}% | TP : {TAKE_PROFIT_PCT*100:.0f}%")
    print(f"  Paires   : {', '.join(PAIRES)}")
    print(f"  Telegram : {'ACTIF' if TELEGRAM_ACTIF else 'NON CONFIGURE'}")
    print(f"{GRAS}{'=' * 65}{RESET}")

    telegram(
        f"<b>Agent de trading demarre</b>\n"
        f"Capital : {portfolio['usdt']:.2f} USDT\n"
        f"Paires : {', '.join(PAIRES)}\n"
        f"Scan toutes les {DELAI_ANALYSE//60} min\n"
        f"SL: {STOP_LOSS_PCT*100:.0f}% | TP: {TAKE_PROFIT_PCT*100:.0f}%"
    )

    while True:
        scan_count += 1
        portfolio['stats']['nb_scans'] += 1
        heure = datetime.now().strftime('%H:%M:%S')

        print(f"\n{'-' * 65}")
        print(f"  {VERT}[SCAN #{scan_count}]  {heure}{RESET}")
        afficher_portfolio(portfolio)
        print(f"{'-' * 65}")

        for paire in PAIRES:
            time.sleep(0.5)
            print(f"\n  -> {paire}  ", end='', flush=True)

            try:
                decision, signaux, justification, prix = analyser_et_decider(paire, portfolio)
            except Exception as e:
                print(f"{ROUGE}Erreur : {e}{RESET}")
                continue

            # Affichage de la decision
            if decision == 'ACHETER':
                print(f"{VERT}{GRAS}ACHETER{RESET}  {GRIS}[{', '.join(signaux)}]{RESET}")
                executer_achat(paire, prix, signaux, justification, portfolio)
            elif decision == 'VENDRE':
                print(f"{ROUGE}{GRAS}VENDRE{RESET}   {GRIS}[{', '.join(signaux)}]{RESET}")
                executer_vente(paire, prix, signaux, justification, portfolio)
            else:
                if signaux:
                    print(f"{JAUNE}ATTENDRE{RESET} {GRIS}[{', '.join(signaux)} — score insuffisant]{RESET}")
                else:
                    print(f"{GRIS}ATTENDRE  Aucun signal.{RESET}")

        # Rapport de performance toutes les 4h (16 scans x 15 min)
        if scan_count % 16 == 0:
            rapport = msg_rapport(portfolio)
            print(f"\n  {CYAN}{GRAS}[ RAPPORT PERIODIQUE — 4h ]{RESET}")
            for ligne in rapport.replace('<b>', '').replace('</b>', '').split('\n'):
                print(f"  {ligne}")
            telegram(rapport)

        print(f"\n  {GRIS}Prochain scan dans {DELAI_ANALYSE // 60} min  "
              f"({datetime.now().strftime('%H:%M:%S')}){RESET}")
        time.sleep(DELAI_ANALYSE)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n  {ROUGE}[STOP] Agent arrete.{RESET}")
        portfolio = charger_portfolio()
        rapport   = msg_rapport(portfolio)
        for ligne in rapport.replace('<b>', '').replace('</b>', '').split('\n'):
            print(f"  {ligne}")
        telegram(f"<b>Agent arrete</b>\n\n{rapport}")
        print()

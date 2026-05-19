#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Bot de trading algorithmique - Analyse technique crypto
Surveille BTC/USDT, ETH/USDT, BNB/USDT sur Binance (lecture seule, sans cle API)
"""

import ccxt
import pandas as pd
import time
import os
from datetime import datetime

# Force l'encodage UTF-8 pour le terminal Windows
os.environ['PYTHONIOENCODING'] = 'utf-8'

# ===================================================================
# CONFIGURATION - modifiez ces parametres selon vos besoins
# ===================================================================

PAIRES = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT']
INTERVALLE_BOUGIES = '15m'      # Timeframe : 1m, 5m, 15m, 1h...
DELAI_ANALYSE = 15 * 60         # Secondes entre chaque analyse
FICHIER_ALERTES = 'alerts.txt'  # Fichier de sortie

# Parametres RSI
RSI_PERIODE  = 14
RSI_SURVENTE = 30   # Sous 30 = survente = possible signal achat
RSI_SURACHAT = 70   # Dessus 70 = surachat = possible signal vente

# Moyennes mobiles
MA_COURTE = 20
MA_LONGUE  = 50

# Volume : alerte si volume > moyenne * SEUIL_VOLUME
SEUIL_VOLUME = 3.0

# Nombre de bougies a recuperer (doit rester > MA_LONGUE + RSI_PERIODE)
NB_BOUGIES = 200

# ===================================================================
# CODES COULEUR TERMINAL (ANSI)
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
# CONNEXION A BINANCE (mode public, sans authentification)
# ===================================================================

exchange = ccxt.binance({
    'enableRateLimit': True,  # Respecte automatiquement les limites de l'API
    'timeout': 15000,         # Abandonne la requete apres 15 secondes
})


# ===================================================================
# RECUPERATION DES DONNEES
# ===================================================================

def recuperer_donnees(paire):
    """
    Recupere les bougies OHLCV depuis Binance.
    Retourne un DataFrame pandas, ou None en cas d'erreur.
    """
    try:
        ohlcv = exchange.fetch_ohlcv(paire, timeframe=INTERVALLE_BOUGIES, limit=NB_BOUGIES)
        df = pd.DataFrame(ohlcv, columns=['timestamp', 'open', 'high', 'low', 'close', 'volume'])
        df['timestamp'] = pd.to_datetime(df['timestamp'], unit='ms')
        df.set_index('timestamp', inplace=True)
        return df
    except Exception as e:
        print(f"{ROUGE}  [!] Erreur recuperation {paire} : {e}{RESET}")
        return None


# ===================================================================
# CALCUL DES INDICATEURS TECHNIQUES
# ===================================================================

def calculer_rsi(closes, periode=14):
    """
    Calcule le RSI (Relative Strength Index) avec la methode de Wilder.
    """
    delta  = closes.diff()
    gains  = delta.clip(lower=0)
    pertes = -delta.clip(upper=0)

    avg_gain  = gains.ewm(alpha=1 / periode, min_periods=periode).mean()
    avg_perte = pertes.ewm(alpha=1 / periode, min_periods=periode).mean()

    rs  = avg_gain / avg_perte
    rsi = 100 - (100 / (1 + rs))
    return rsi


# ===================================================================
# ANALYSE D'UNE PAIRE
# ===================================================================

def analyser_paire(paire):
    """
    Analyse une paire et retourne une liste de signaux detectes.
    """
    df = recuperer_donnees(paire)

    if df is None or len(df) < MA_LONGUE + RSI_PERIODE + 5:
        return []

    signaux     = []
    prix_actuel = df['close'].iloc[-1]
    heure       = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

    # --- 1. RSI ---------------------------------------------------
    rsi        = calculer_rsi(df['close'], RSI_PERIODE)
    valeur_rsi = rsi.iloc[-1]

    if not pd.isna(valeur_rsi):
        if valeur_rsi < RSI_SURVENTE:
            signaux.append({
                'paire':  paire,
                'signal': f'RSI SURVENTE ({valeur_rsi:.1f} < {RSI_SURVENTE}) - signal achat potentiel',
                'type':   'RSI',
                'prix':   prix_actuel,
                'heure':  heure,
            })
        elif valeur_rsi > RSI_SURACHAT:
            signaux.append({
                'paire':  paire,
                'signal': f'RSI SURACHAT ({valeur_rsi:.1f} > {RSI_SURACHAT}) - signal vente potentiel',
                'type':   'RSI',
                'prix':   prix_actuel,
                'heure':  heure,
            })

    # --- 2. Moyennes mobiles MA20 / MA50 --------------------------
    df['MA20'] = df['close'].rolling(MA_COURTE).mean()
    df['MA50'] = df['close'].rolling(MA_LONGUE).mean()

    ma20_avant  = df['MA20'].iloc[-2]
    ma50_avant  = df['MA50'].iloc[-2]
    ma20_actuel = df['MA20'].iloc[-1]
    ma50_actuel = df['MA50'].iloc[-1]

    if pd.notna(ma20_avant) and pd.notna(ma50_avant):
        # Golden Cross : MA20 passe au-dessus de MA50 (signal haussier)
        if ma20_avant <= ma50_avant and ma20_actuel > ma50_actuel:
            signaux.append({
                'paire':  paire,
                'signal': f'GOLDEN CROSS MA{MA_COURTE} croise MA{MA_LONGUE} a la hausse',
                'type':   'MA',
                'prix':   prix_actuel,
                'heure':  heure,
            })
        # Death Cross : MA20 passe en-dessous de MA50 (signal baissier)
        elif ma20_avant >= ma50_avant and ma20_actuel < ma50_actuel:
            signaux.append({
                'paire':  paire,
                'signal': f'DEATH CROSS MA{MA_COURTE} croise MA{MA_LONGUE} a la baisse',
                'type':   'MA',
                'prix':   prix_actuel,
                'heure':  heure,
            })

    # --- 3. Volume anormal ----------------------------------------
    volume_actuel = df['volume'].iloc[-1]
    volume_moyen  = df['volume'].iloc[-21:-1].mean()  # Moyenne des 20 bougies precedentes

    if volume_moyen > 0 and volume_actuel > volume_moyen * SEUIL_VOLUME:
        ratio = volume_actuel / volume_moyen
        signaux.append({
            'paire':  paire,
            'signal': f'VOLUME ANORMAL (x{ratio:.1f} la moyenne sur 20 bougies)',
            'type':   'VOLUME',
            'prix':   prix_actuel,
            'heure':  heure,
        })

    return signaux


# ===================================================================
# GESTION DES ALERTES
# ===================================================================

COULEURS_SIGNAL = {
    'RSI':    JAUNE,
    'MA':     CYAN,
    'VOLUME': MAGENTA,
}

def enregistrer_alerte(signal):
    """
    Affiche l'alerte dans le terminal et l'ecrit dans alerts.txt.
    """
    ligne = (
        f"[{signal['heure']}] "
        f"{signal['paire']:12s} | "
        f"{signal['signal']:<55s} | "
        f"Prix : {signal['prix']:.4f} USDT\n"
    )

    couleur = COULEURS_SIGNAL.get(signal['type'], RESET)
    print(f"  {couleur}{GRAS}[ALERTE]{RESET} {couleur}{ligne.strip()}{RESET}")

    with open(FICHIER_ALERTES, 'a', encoding='utf-8') as f:
        f.write(ligne)


# ===================================================================
# BOUCLE PRINCIPALE
# ===================================================================

def main():
    print(f"\n{GRAS}{'=' * 60}{RESET}")
    print(f"{GRAS}  BOT DE TRADING - Analyse Technique Crypto{RESET}")
    print(f"  Paires : {', '.join(PAIRES)}")
    print(f"  Intervalle : toutes les {DELAI_ANALYSE // 60} minutes")
    print(f"  Alertes dans : {GRAS}{FICHIER_ALERTES}{RESET}")
    print(f"  {GRIS}Arret : Ctrl+C{RESET}")
    print(f"{GRAS}{'=' * 60}{RESET}")

    while True:
        heure_scan = datetime.now().strftime('%H:%M:%S')
        print(f"\n{'-' * 60}")
        print(f"  {VERT}[SCAN] Demarre a {heure_scan}{RESET}")
        print(f"{'-' * 60}")

        nb_alertes_total = 0

        for paire in PAIRES:
            time.sleep(0.5)   # Petit delai entre les paires pour eviter le rate limit
            print(f"  -> Analyse {paire}...", end='  ', flush=True)

            try:
                signaux = analyser_paire(paire)
            except Exception as e:
                print(f"{ROUGE}Erreur : {e}{RESET}")
                continue

            if signaux:
                print(f"{JAUNE}{len(signaux)} signal(s) detecte(s){RESET}")
                for signal in signaux:
                    enregistrer_alerte(signal)
                nb_alertes_total += len(signaux)
            else:
                print(f"{GRIS}Aucun signal.{RESET}")

        print(f"\n  {VERT}[OK] Scan termine -- {nb_alertes_total} alerte(s){RESET}")
        print(f"  {GRIS}Prochain scan dans {DELAI_ANALYSE // 60} min "
              f"({datetime.now().strftime('%H:%M:%S')}){RESET}")

        time.sleep(DELAI_ANALYSE)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n\n  {ROUGE}[STOP] Bot arrete par l'utilisateur.{RESET}\n")

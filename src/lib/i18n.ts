import type { Lang } from '../config';

// Phone UI strings per language. Proper nouns (ZUSD, Token-2022, devnet, Solana
// Explorer) are kept as-is across languages.
export interface Strings {
  welcomeBack: string;
  availableBalance: string;
  send: string;
  withdraw: string;
  recent: string;
  noTx: string;
  loading: string;
  activity: string;
  home: string;
  sendZusd: string;
  balanceLine: (amt: string) => string;
  to: string;
  sending: string;
  sendBtn: (amt: string) => string;
  yourDevnetWallet: string;
  withdrawDesc: string;
  withdrawBtn: (amt: string) => string;
  burning: string;
  releasing: string;
  viewWallet: string;
  viewExplorer: string;
  done: string;
  sentTo: (name: string) => string;
  withdrawnTo: string;
  addressCopied: string;
  rowSentTo: (name: string) => string;
  rowReceivedFrom: (name: string) => string;
  rowWithdrew: string;
  rowDeposit: string;
}

export const STRINGS: Record<Lang, Strings> = {
  en: {
    welcomeBack: 'Welcome back',
    availableBalance: 'Available balance',
    send: 'Send',
    withdraw: 'Withdraw',
    recent: 'Recent',
    noTx: 'No transactions yet',
    loading: 'Loading…',
    activity: 'Activity',
    home: 'Home',
    sendZusd: 'Send ZUSD',
    balanceLine: (a) => `Balance ${a} ZUSD`,
    to: 'To',
    sending: 'Sending…',
    sendBtn: (a) => `Send ${a} ZUSD`,
    yourDevnetWallet: 'Your devnet wallet',
    withdrawDesc: 'Burns ZUSD in the channel and releases it back to devnet as Token-2022.',
    withdrawBtn: (a) => `Withdraw ${a} ZUSD`,
    burning: 'Burning ZUSD in the channel',
    releasing: 'Operator releasing to devnet…',
    viewWallet: 'View wallet on Solana Explorer ↗',
    viewExplorer: 'View on Solana Explorer ↗',
    done: 'Done',
    sentTo: (n) => `sent to ${n}`,
    withdrawnTo: 'withdrawn to your devnet wallet',
    addressCopied: 'Address copied',
    rowSentTo: (n) => `Sent to ${n}`,
    rowReceivedFrom: (n) => `Received from ${n}`,
    rowWithdrew: 'Withdrew to devnet',
    rowDeposit: 'Deposit',
  },
  es: {
    welcomeBack: 'Bienvenida de nuevo',
    availableBalance: 'Saldo disponible',
    send: 'Enviar',
    withdraw: 'Retirar',
    recent: 'Reciente',
    noTx: 'Aún no hay transacciones',
    loading: 'Cargando…',
    activity: 'Actividad',
    home: 'Inicio',
    sendZusd: 'Enviar ZUSD',
    balanceLine: (a) => `Saldo ${a} ZUSD`,
    to: 'Para',
    sending: 'Enviando…',
    sendBtn: (a) => `Enviar ${a} ZUSD`,
    yourDevnetWallet: 'Tu cartera en devnet',
    withdrawDesc: 'Quema ZUSD en el canal y lo libera de vuelta a devnet como Token-2022.',
    withdrawBtn: (a) => `Retirar ${a} ZUSD`,
    burning: 'Quemando ZUSD en el canal',
    releasing: 'El operador libera a devnet…',
    viewWallet: 'Ver cartera en Solana Explorer ↗',
    viewExplorer: 'Ver en Solana Explorer ↗',
    done: 'Hecho',
    sentTo: (n) => `enviado a ${n}`,
    withdrawnTo: 'retirado a tu cartera en devnet',
    addressCopied: 'Dirección copiada',
    rowSentTo: (n) => `Enviado a ${n}`,
    rowReceivedFrom: (n) => `Recibido de ${n}`,
    rowWithdrew: 'Retirado a devnet',
    rowDeposit: 'Depósito',
  },
  fr: {
    welcomeBack: 'Bon retour',
    availableBalance: 'Solde disponible',
    send: 'Envoyer',
    withdraw: 'Retirer',
    recent: 'Récent',
    noTx: 'Aucune transaction',
    loading: 'Chargement…',
    activity: 'Activité',
    home: 'Accueil',
    sendZusd: 'Envoyer des ZUSD',
    balanceLine: (a) => `Solde ${a} ZUSD`,
    to: 'À',
    sending: 'Envoi…',
    sendBtn: (a) => `Envoyer ${a} ZUSD`,
    yourDevnetWallet: 'Votre portefeuille devnet',
    withdrawDesc: 'Brûle des ZUSD dans le canal et les renvoie sur devnet en Token-2022.',
    withdrawBtn: (a) => `Retirer ${a} ZUSD`,
    burning: 'Destruction des ZUSD dans le canal',
    releasing: "L'opérateur libère vers devnet…",
    viewWallet: 'Voir le portefeuille sur Solana Explorer ↗',
    viewExplorer: 'Voir sur Solana Explorer ↗',
    done: 'Terminé',
    sentTo: (n) => `envoyé à ${n}`,
    withdrawnTo: 'retiré vers votre portefeuille devnet',
    addressCopied: 'Adresse copiée',
    rowSentTo: (n) => `Envoyé à ${n}`,
    rowReceivedFrom: (n) => `Reçu de ${n}`,
    rowWithdrew: 'Retiré vers devnet',
    rowDeposit: 'Dépôt',
  },
};

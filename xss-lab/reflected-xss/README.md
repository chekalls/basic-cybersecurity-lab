# Lab XSS réfléchi (Reflected XSS)

Ce dossier contient un petit lab pour comprendre et tester une attaque **XSS réfléchi**.

## 1. C'est quoi le XSS réfléchi ?

XSS signifie **Cross-Site Scripting** (script injecté dans une autre page).

C'est une faille qui permet à un attaquant de faire exécuter son propre code JavaScript dans le navigateur d'une victime.

On parle de XSS **réfléchi** quand la donnée dangereuse arrive par la requête (ici, dans l'URL), est **immédiatement renvoyée par la page** dans la réponse, sans être stockée. Le script de l'attaquant n'est donc pas enregistré sur le serveur : il est « réfléchi » à chaque fois que la victime ouvre le lien piégé.

Exemple simple :

1. La page lit le paramètre `search` dans l'URL.
2. Elle l'affiche dans la page.
3. Si l'attaquant met du HTML ou du JavaScript dans `search`, et si la page l'insère sans le filtrer, le navigateur exécute ce code.

## 2. Le lab : comment il fonctionne

Le fichier `index.html` contient une page avec :

- un formulaire de recherche (`<form method="get">`) avec le champ `search` ;
- un script qui lit `window.location.search` avec `URLSearchParams` ;
- un affichage du résultat avec `resultText.innerHTML = ...`.

Le problème est dans cette ligne :

```js
resultText.innerHTML = `Vous avez recherché : ${searchTerm}`;
```

`innerHTML` dit au navigateur : « prends cette chaîne et traite-la comme du HTML ».
Si `searchTerm` vient de l'URL, l'attaquant contrôle du HTML.

> À noter : dans un code sûr, on utilise `textContent` (et non `innerHTML`). `textContent` affiche le texte brut et n'exécute jamais de balises.

## 3. Lancer le lab

Ouvre simplement `index.html` dans un navigateur, ou lance un serveur local depuis ce dossier :

```bash
python3 -m http.server 8000
```

Puis ouvre :

```
http://localhost:8000/index.html
```

La barre de recherche ajoute `?search=...` à l'URL. Tu peux aussi écrire l'URL à la main.

## 4. L'attaque, étape par étape

### Étape A : trouver le point d'entrée

L'attaquant repère que la page affiche le paramètre d'URL `search` dans le résultat.
Il teste avec un texte normal :

```
http://localhost:8000/index.html?search=bonjour
```

La page affiche : `Vous avez recherché : bonjour`.

### Étape B : vérifier que le HTML est interprété

Il envoie une balise HTML simple dans `search` :

```
http://localhost:8000/index.html?search=<b>test</b>
```

Si le mot **test** s'affiche en gras, c'est que la page insère bien la valeur comme du HTML : la faille est confirmée.

### Étape C : injecter un script

`innerHTML` n'exécute pas les balises `<script>`, mais il exécute les attributs d'événement comme `onerror` ou `onload`. L'attaquant utilise donc une image qui échoue à charger :

```
http://localhost:8000/index.html?search=<img src=x onerror=alert('XSS')>
```

Dans une URL, il faut encoder certains caractères (espaces, chevrons, quotes). La forme encodée ressemble à :

```
http://localhost:8000/index.html?search=%3Cimg%20src%3Dx%20onerror%3Dalert(%27XSS%27)%3E
```

Résultat : quand la victime ouvre ce lien, le navigateur crée une `<img>` avec `src=x` (image inexistante), déclenche l'événement `onerror`, et exécute `alert('XSS')`.

Autre payload possible :

```
?search=<svg onload=alert('XSS')>
```

### Étape D : l'envoyer à la victime

Comme la valeur est dans l'URL, l'attaquant n'a pas besoin d'accéder au serveur. Il envoie le lien piégé par e-mail, message ou réseau social.

Le piège fonctionne si **la victime ouvre le lien**. La page légitime (le vrai site) exécute alors le script de l'attaquant. La victime fait confiance au site d'origine, donc l'attaque est discrète.

### Étape E : ce que l'attaquant peut faire

Avec `alert('XSS')`, on ne fait qu'afficher une boîte de dialogue : c'est la preuve de concept.
Dans un vrai scénario, le JavaScript injecté peut :

- lire ou modifier le contenu de la page ;
- voler des données affichées ou des saisies (formulaires) ;
- envoyer des requêtes au nom de la victime (action CSRF) ;
- voler un jeton de session s'il est accessible en JavaScript (cookie non `HttpOnly`) ;
- rediriger la victime vers un faux site de connexion (phishing).

## 5. Pourquoi ça arrive ?

Parce que la page fait confiance à une donnée qui vient de l'utilisateur. Toute donnée venant de l'URL, d'un champ de formulaire, d'un cookie ou d'un en-tête HTTP peut être modifiée par un attaquant. Il faut toujours la considérer comme non fiable.

## 6. Mesures de protection

L'objectif est simple : **ne jamais laisser le navigateur interpréter une donnée utilisateur comme du code ou du HTML**.

### 6.1 Afficher le texte comme du texte (la mesure principale)

Remplacer :

```js
resultText.innerHTML = `Vous avez recherché : ${searchTerm}`;
```

par :

```js
resultText.textContent = `Vous avez recherché : ${searchTerm}`;
```

`textContent` affiche ` <img src=x onerror=alert(1)> ` tel quel, comme un simple texte. Aucune balise n'est créée, aucun script n'est exécuté.

Règle générale :

- utiliser `textContent` (ou `innerText`) pour du texte ;
- éviter `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` avec des données utilisateur ;
- si l'on crée des éléments, utiliser `document.createElement` et `setAttribute`.

### 6.2 Si le HTML est vraiment nécessaire : échapper les caractères

Quand il faut insérer une donnée dans du HTML, il faut transformer les caractères spéciaux en entités HTML :

| Caractère | Entité |
|-----------|--------|
| `&` | `&amp;` |
| `<` | `&lt;` |
| `>` | `&gt;` |
| `"` | `&quot;` |
| `'` | `&#39;` |

En JavaScript, on peut écrire une petite fonction d'échappement :

```js
function escapeHtml(str) {
    return str
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}
```

Puis :

```js
resultText.innerHTML = `Vous avez recherché : ${escapeHtml(searchTerm)}`;
```

Attention au contexte : les règles diffèrent selon que la donnée va dans du HTML, dans un attribut, dans une URL, ou dans du JavaScript. Dans ce lab, le contexte est du HTML, donc l'échappement ci-dessus suffit. `textContent` reste la solution la plus sûre et la plus simple.

### 6.3 Valider les données côté serveur

Le serveur doit aussi vérifier et limiter ce qu'il accepte, surtout si la donnée est stockée quelque part. Exemple : une recherche ne doit accepter que des caractères raisonnables et une longueur maximale. La validation côté serveur complète les protections d'affichage, elle ne les remplace pas.

### 6.4 La Content Security Policy (CSP)

La CSP est un en-tête HTTP envoyé par le serveur qui dit au navigateur quelles sources de scripts sont autorisées. Exemple :

```
Content-Security-Policy: default-src 'self'; script-src 'self'
```

Cela interdit les scripts « en ligne » (comme `onerror=...` dans un attribut), ce qui bloque la plupart des injections XSS. La CSP est une deuxième couche de sécurité : elle ne corrige pas la faille, mais limite les dégâts.

### 6.5 Protéger les cookies

Mettre l'option `HttpOnly` sur les cookies de session. Le JavaScript ne peut alors plus lire ces cookies, même en cas de XSS. Ajouter aussi `Secure` (HTTPS uniquement) et `SameSite`.

```
Set-Cookie: session=...; HttpOnly; Secure; SameSite=Lax
```

### 6.6 Encoder les URL et les liens

Quand une donnée utilisateur entre dans une URL, l'encoder avec `encodeURIComponent`. Ne jamais laisser l'utilisateur fournir directement un lien `javascript:` cliquable.

### 6.7 Éviter les bibliothèques risquées

Ne pas passer de données utilisateur dans des fonctions qui interprètent du HTML ou du JavaScript (`eval`, `setTimeout` avec une chaîne, `jQuery.html()`). Si un outil de templating est utilisé, garder l'échappement automatique activé (ne pas l'utiliser avec du HTML brut).

## 7. Résumé rapide

- XSS réfléchi : le code de l'attaquant arrive par l'URL et repart dans la page.
- Cause dans ce lab : `innerHTML` sur une valeur venant de `window.location.search`.
- Preuve : `?search=<img src=x onerror=alert('XSS')>`.
- Correctif principal : `textContent` au lieu de `innerHTML`.
- Défense en profondeur : échapper si HTML nécessaire, valider côté serveur, CSP, cookies `HttpOnly`, encodage des URL.

## 8. Vérifier le correctif

Dans `index.html`, remplace `innerHTML` par `textContent`, puis rouvre le lien piégé :

```
http://localhost:8000/index.html?search=<img src=x onerror=alert('XSS')>
```

La balise s'affiche maintenant comme du texte et aucune alerte n'apparaît. La faille est corrigée.

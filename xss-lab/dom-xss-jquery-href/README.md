# Lab DOM XSS via jQuery et href

Ce dossier contient un petit lab pour comprendre et tester une attaque **XSS DOM** (DOM-based XSS).
La faille vient ici de l'utilisation de **jQuery** pour modifier l'attribut `href` d'un lien à partir de l'URL (`location.search`).

> Ce dossier s'appelait avant `jquery-selector`. Il a été renommé `dom-xss-jquery-href` pour décrire la vraie vulnérabilité : un XSS côté navigateur (DOM) à cause d'un `href` modifié par jQuery.

## 1. C'est quoi un XSS DOM ?

XSS signifie **Cross-Site Scripting** : injecter du code JavaScript dans le navigateur d'une victime.

Dans un XSS **réfléchi**, le code passe par le serveur puis revient dans la page.
Dans un XSS **DOM**, le serveur n'est pas touché : c'est le JavaScript de la page qui lit une donnée dangereuse (ici dans l'URL) et l'écrit dans la page (ici dans un lien). Le code s'exécute quand la victime clique sur ce lien.

## 2. Le lab : comment il fonctionne

Fichiers :

- `index.html` : page d'accueil avec deux liens vers `page1.html` :
  - un lien normal : `page1.html?returnPath=index.html` ;
  - un lien de démonstration piégé : `page1.html?returnPath=javascript:alert('sdsd')`.
- `page1.html` : page avec un lien « Retour » (`id="return-link"`) dont le `href` par défaut est `index.html`.
- `script.js` : lit `returnPath` dans `window.location.search` avec `URLSearchParams`, puis remplace le `href` du lien avec jQuery :

```js
const returnPath = new URLSearchParams(window.location.search).get("returnPath");
$("#return-link").attr("href", returnPath);
```

Le problème : la valeur vient de l'URL et elle est écrite telle quelle dans un `href`.
Le navigateur accepte différents schémas dans un lien : `https://`, `mailto:`, `tel:`… mais aussi **`javascript:`**.
Un `href="javascript:..."` n'est pas un lien vers une page : c'est du code JavaScript exécuté au clic.

> REMARQUE : `innerHTML` n'est pas la seule façon de faire un XSS. Ici, il n'y a pas de HTML injecté, mais un **lien piégé** via l'attribut `href`.

## 3. Lancer le lab

Depuis ce dossier :

```bash
python3 -m http.server 8000
```

Puis ouvre :

```
http://localhost:8000/index.html
```

Clique sur « Page 1 — retour normal » : le retour vers l'accueil fonctionne.

## 4. L'attaque, étape par étape

### Étape A : observer le système de retour

L'URL de la page 1 contient un paramètre `returnPath` :

```
http://localhost:8000/page1.html?returnPath=index.html
```

Le lien « Retour » pointe vers `index.html`. L'attaquant comprend que le site lit ce paramètre pour définir la destination du retour.

### Étape B : injecter un schéma `javascript:`

L'attaquant remplace la valeur par du code JavaScript :

```
http://localhost:8000/page1.html?returnPath=javascript:alert('sdsd')
```

Dans l'URL encodée (les caractères spéciaux sont remplacés par `%XX`) :

```
http://localhost:8000/page1.html?returnPath=javascript%3Aalert(%27sdsd%27)
```

Le script de la page lit la valeur et fait :

```html
<a id="return-link" href="javascript:alert('sdsd')">Retour</a>
```

### Étape C : la victime clique

Quand la victime clique sur « Retour », le navigateur exécute `alert('sdsd')` dans le contexte du site. C'est la preuve de la faille.

### Étape D : l'envoyer à la victime

L'attaquant envoie le lien piégé par e-mail, message ou réseau social. La victime voit un lien vers le vrai site. Elle clique sur « Retour » et le code de l'attaquant s'exécute.

En vrai, l'attaquant remplace `alert('sdsd')` par un code plus dangereux. Par exemple, envoyer `document.cookie` vers un serveur qu'il contrôle, ou rediriger vers une fausse page de connexion.

## 5. Pourquoi ça arrive ?

La page fait confiance à une donnée qui vient de l'utilisateur (l'URL). Elle l'écrit dans un endroit spécial : un attribut `href`. Cet attribut n'accepte pas seulement des adresses web, il accepte aussi le schéma `javascript:` qui exécute du code.

Deux conditions sont réunies :

1. une **source** modifiable par l'attaquant : `location.search` ;
2. un **sink** (endroit où la donnée est écrite) dangereux : `$("#return-link").attr("href", ...)`.

## 6. Autres anomalies potentielles autour de ce sujet

Voici d'autres problèmes liés à ce petit système de retour et à jQuery. Ils ne sont pas tous nécessaires pour l'attaque ci-dessus, mais ils sont importants à connaître.

### 6.1 Open redirect (redirection ouverte)

Si `returnPath` vaut `https://site-malveillant.example`, le lien « Retour » envoie la victime vers un autre site. Le site légitime sert alors de tremplin pour du phishing. Il faut aussi bloquer les liens externes, pas seulement `javascript:`.

### 6.2 Le contournement des filtres par liste noire

Bloquer simplement le mot `javascript:` ne suffit pas. Un attaquant peut :

- mettre des majuscules : `JaVaScRiPt:alert(1)` ;
- ajouter des espaces ou des caractères de contrôle : `java\tscript:alert(1)` ;
- encoder des caractères dans l'URL : `javascript%3Aalert(1)` (décodé par `URLSearchParams`).

Pour une protection fiable, il faut une **liste blanche** (autoriser seulement des valeurs connues), pas une liste noire.

### 6.3 XSS via les sélecteurs jQuery

jQuery est aussi dangereux quand on lui passe une chaîne non fiable dans `$(...)`, par exemple `$(location.hash)` ou `$("a[href='" + valeur + "']")`.
Selon la version de jQuery, `$(...)` peut créer du HTML à partir de cette chaîne, et une valeur bien choisie peut injecter des balises ou casser le sélecteur. Des failles connues (CVE-2020-11022, CVE-2020-11023) ont été corrigées dans jQuery 3.5.0 et plus.
Ici, le lab utilise jQuery 3.7.1, mais la bonne pratique reste de ne jamais passer de donnée utilisateur dans un sélecteur. On peut utiliser `document.querySelector` avec une validation, ou des identifiants fixes (`#return-link`).

### 6.4 Mauvais usage de `.attr()` sur `href`

Écrire `$(...).attr("href", valeur)` avec une valeur non contrôlée est le cœur du problème. Même `prop("href", valeur)` ne corrige rien : le schéma `javascript:` reste accepté. Le correctif n'est pas de changer de méthode jQuery, mais de **valider la valeur** avant de l'écrire.

### 6.5 Gestionnaires d'événements en ligne (`onclick=...`)

L'ancienne version de `page1.html` contenait un `onclick="alert(document.cookie)"` dans un lien (avec en plus une erreur de syntaxe dans l'attribut HTML : un guillemet en trop). Les attributs `onclick` sont du JavaScript dans le HTML : c'est une porte d'entrée XSS et une mauvaise pratique. La version actuelle du lab ne les utilise plus. Il faut écouter les événements dans un fichier JavaScript séparé.

### 6.6 Cookies lisibles par JavaScript

Un cookie sans l'option `HttpOnly` est lisible avec `document.cookie`. En cas de XSS, l'attaquant peut voler la session de la victime. Il faut ajouter `HttpOnly`, `Secure` et `SameSite` aux cookies de session.

### 6.7 jQuery chargé depuis un CDN sans intégrité

Le lab charge jQuery depuis `code.jquery.com` avec une balise `<script>` simple. Si le CDN est compromis ou le réseau attaqué, un autre script peut être chargé. En production, on ajoute `integrity` (SRI) et `crossorigin`, ou on héberge jQuery localement. Il faut aussi garder jQuery à jour.

### 6.8 Absence de Content Security Policy (CSP)

Sans CSP, le navigateur autorise les liens `javascript:`. Une bonne CSP bloque ces liens et limite l'impact d'une injection.

### 6.9 Décodage de l'URL et caractères spéciaux

`URLSearchParams` décode la valeur : `%3A` devient `:`, `+` devient un espace. Il ne faut donc pas supposer que la valeur brute dans l'URL est identique à la valeur utilisée par la page. C'est aussi pour cela que les contrôles doivent se faire sur la valeur finale.

## 7. Mesures de protection

L'objectif : **ne jamais laisser une donnée venant de l'utilisateur devenir un lien ou du code**.

### 7.1 La meilleure solution : une liste blanche de destinations

Ne pas accepter une URL libre. Accepter seulement une clé connue, puis choisir la destination dans une table fixe :

```js
const returnPaths = {
    home: "index.html",
    page2: "page2.html"
};

const key = new URLSearchParams(window.location.search).get("returnPath");
const safePath = returnPaths[key] || "index.html";

$("#return-link").attr("href", safePath);
```

Ici, même si l'attaquant met `javascript:alert('sdsd')`, la clé n'existe pas et le lien reste `index.html`.

### 7.2 Si une URL doit vraiment être acceptée : valider avec `URL`

On peut analyser la valeur avec `new URL()` et n'accepter que ce qui est strictement autorisé :

```js
function isSafeReturnPath(value) {
    if (!value) return false;

    try {
        const url = new URL(value, window.location.origin);

        // Uniquement le même site
        if (url.origin !== window.location.origin) return false;

        // Uniquement http ou https (donc pas javascript:, data:, etc.)
        if (url.protocol !== "http:" && url.protocol !== "https:") return false;

        return true;
    } catch (e) {
        return false;
    }
}

const params = new URLSearchParams(window.location.search);
const returnPath = params.get("returnPath");

$("#return-link").attr("href", isSafeReturnPath(returnPath) ? returnPath : "index.html");
```

Points importants :

- `new URL("javascript:alert(1)")` a le protocole `javascript:` → refusé ;
- une URL vers un autre site a une origine différente → refusée ;
- une valeur vide ou invalide → lien par défaut.

### 7.3 Ne pas mettre de données utilisateur dans un `href`

La méthode la plus simple : le système de retour ne doit pas dépendre d'une valeur libre dans l'URL. On peut utiliser l'historique du navigateur (`history.back()`), ou des pages fixes codées en dur.

### 7.4 Protéger les cookies

Ajouter `HttpOnly` (invisible pour JavaScript), `Secure` (HTTPS uniquement) et `SameSite` :

```
Set-Cookie: session=...; HttpOnly; Secure; SameSite=Lax
```

### 7.5 Ajouter une Content Security Policy

Exemple d'en-tête envoyé par le serveur :

```
Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none'
```

Cela empêche l'exécution des `javascript:` dans les liens et des scripts en ligne.

### 7.6 Bonnes pratiques jQuery et JavaScript

- ne jamais passer de valeur utilisateur dans `$(...)` ;
- utiliser des sélecteurs fixes et des identifiants ;
- pas d'attribut `onclick` dans le HTML ;
- charger jQuery avec SRI ou localement, et le garder à jour ;
- échapper les données si elles sont affichées comme texte (`textContent`).

### 7.7 Côté serveur

Si le serveur fournit le lien de retour, il doit aussi valider la destination avec une liste blanche. La validation côté navigateur peut être contournée par un attaquant, même si elle est nécessaire pour protéger l'utilisateur.

## 8. Résumé rapide

- Vulnérabilité : **XSS DOM** via `href` modifié par jQuery à partir de `location.search`.
- Source : paramètre d'URL `returnPath`.
- Sink : `$("#return-link").attr("href", returnPath)`.
- Charge utile : `?returnPath=javascript:alert('sdsd')`.
- Déclenchement : clic de la victime sur le lien « Retour ».
- Correctif principal : liste blanche de destinations (ou validation stricte avec `new URL` : même origine + `http:`/`https:` seulement).
- Autres risques : open redirect, contournement par liste noire, sélecteurs jQuery dangereux, `onclick` en ligne, cookies sans `HttpOnly`, CDN sans SRI, absence de CSP.

## 9. Vérifier le correctif

Applique la liste blanche de la section 7.1 dans `script.js`, puis ouvre :

```
http://localhost:8000/page1.html?returnPath=javascript:alert('sdsd')
```

Clique sur « Retour » : la page revient vers `index.html` et aucune alerte ne s'affiche. La faille est corrigée.

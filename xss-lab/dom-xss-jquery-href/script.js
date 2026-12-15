// Lab XSS DOM : modification du href avec jQuery à partir de location.search.
$(function () {
    // Source : le paramètre "returnPath" vient de l'URL (window.location.search).
    const params = new URLSearchParams(window.location.search);
    const returnPath = params.get("returnPath");

    if (returnPath !== null && returnPath !== "") {
        // VULNÉRABILITÉ : on écrit la valeur de l'URL directement dans l'attribut href.
        // Le navigateur accepte le schéma "javascript:" dans un href.
        // Un clic sur le lien exécute alors le code JavaScript fourni.
        $("#return-link").attr("href", returnPath);
    }
});

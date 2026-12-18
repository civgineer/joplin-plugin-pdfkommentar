
(function() {
    if (window.__pdfKommentarRuntimeLoaded) {
        return;
    }

    window.__pdfKommentarRuntimeLoaded = true;

    // ID-en er registrert i index.ts med joplin.contentScripts.register().
    // Runtime-filen lastes som en separat asset og har derfor ikke tilgang til
    // den lokale context.contentScriptId-variabelen i markdownPlugin.js.
    const MARKDOWN_CONTENT_SCRIPT_ID = 'pdfKommentarMarkdown';

    async function navigateToPdfAnnotation(element, editMode) {
        const id = element.getAttribute(
            'data-pdfkommentar-id'
        );

        const filePath = element.getAttribute(
            'data-pdfkommentar-file'
        ) || '';

        const documentName = element.getAttribute(
            'data-pdfkommentar-document'
        ) || '';

        const contentScriptId = element.getAttribute(
            'data-content-script-id'
        );

        if (!id || !contentScriptId) {
            console.error(
                'PDFKommentar: Mangler ID eller contentScriptId.'
            );

            return;
        }

        if (
            !window.webviewApi ||
            typeof window.webviewApi.postMessage !== 'function'
        ) {
            console.error(
                'PDFKommentar: webviewApi er ikke tilgjengelig.'
            );

            return;
        }

        try {
            const response = await window.webviewApi.postMessage(
                contentScriptId,
                {
                    type: editMode ? 'pdfKommentarEdit' : 'pdfKommentarNavigate',
                    id: id,
                    filePath: filePath,
                    documentName: documentName
                }
            );

            if (response && response.error) {
                console.error(
                    'PDFKommentar: Kunne ikke åpne kommentar:',
                    response.error
                );
            }

        } catch (error) {
            console.error(
                'PDFKommentar: Kunne ikke sende melding:',
                error
            );
        }
    }


    // Joplin kan erstatte hele Markdown-innholdet ved oppdatering av notatet.
    // Behold eksisterende DOM-noder for kommentarer som er helt uendret.
    // MutationObserver kjører før neste visuelle opptegning, slik at blokkene
    // ikke blinker når bare prosjekt-/notatinformasjon oppdateres.
    const retainedComments = new Map();
    const internalSwapNodes = new WeakSet();

    function collectCommentBlocks(node, target) {
        if (!node || node.nodeType !== 1) return;
        if (internalSwapNodes.has(node)) {
            internalSwapNodes.delete(node);
            return;
        }
        if (node.matches && node.matches('.pdfkommentar-text[data-pdfkommentar-id]')) {
            target.push(node);
        }
        if (node.querySelectorAll) {
            node.querySelectorAll('.pdfkommentar-text[data-pdfkommentar-id]').forEach(function(item) {
                if (internalSwapNodes.has(item)) {
                    internalSwapNodes.delete(item);
                    return;
                }
                target.push(item);
            });
        }
    }

    function sameCommentMarkup(oldNode, newNode) {
        return oldNode.className === newNode.className &&
            oldNode.innerHTML === newNode.innerHTML &&
            oldNode.getAttribute('data-content-script-id') === newNode.getAttribute('data-content-script-id');
    }

    const commentDomObserver = new MutationObserver(function(records) {
        const removed = [];
        const added = [];

        records.forEach(function(record) {
            record.removedNodes.forEach(function(node) {
                collectCommentBlocks(node, removed);
            });
            record.addedNodes.forEach(function(node) {
                collectCommentBlocks(node, added);
            });
        });

        // Registrer først alle fjernede blokker, slik at flytting mellom
        // Markdown-containere også håndteres i samme observer-runde.
        removed.forEach(function(block) {
            const id = block.getAttribute('data-pdfkommentar-id');
            if (id) retainedComments.set(id, block);
        });

        added.forEach(function(newBlock) {
            const id = newBlock.getAttribute('data-pdfkommentar-id');
            const oldBlock = id && retainedComments.get(id);
            if (!oldBlock || oldBlock === newBlock) return;

            if (sameCommentMarkup(oldBlock, newBlock) && newBlock.parentNode) {
                // Ignorer den neste observer-runden som vår egen DOM-utskifting utløser.
                internalSwapNodes.add(oldBlock);
                internalSwapNodes.add(newBlock);
                newBlock.parentNode.replaceChild(oldBlock, newBlock);
                retainedComments.delete(id);
            } else if (id) {
                // Innholdet er faktisk endret – bruk den nye blokken.
                retainedComments.delete(id);
            }
        });

        // Fjern referanser til blokker som ikke ble gjenbrukt (f.eks. slettede kommentarer).
        if (retainedComments.size) {
            setTimeout(function() { retainedComments.clear(); }, 1200);
        }
    });

    commentDomObserver.observe(document.documentElement || document, {
        childList: true,
        subtree: true
    });

    let pendingSingleClick = null;

    document.addEventListener('click', function(event) {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const diagram = target.closest('.pdfkommentar-diagram[data-pdfkommentar-id]');
        if (diagram) {
            event.preventDefault();
            document.querySelectorAll('.pdfkommentar-diagram-selected').forEach(function(item) { item.classList.remove('pdfkommentar-diagram-selected'); });
            diagram.classList.add('pdfkommentar-diagram-selected');
            const id = diagram.getAttribute('data-pdfkommentar-id');
            const documentId = diagram.getAttribute('data-pdfkommentar-document-id') || '';
            const contentScriptId = diagram.getAttribute('data-content-script-id');
            if (id && contentScriptId && window.webviewApi && typeof window.webviewApi.postMessage === 'function') {
                window.webviewApi.postMessage(contentScriptId, { type: 'pdfKommentarDiagramSelect', id: id, documentId: documentId }).catch(function(error) { console.error('PDFKommentar: Kunne ikke velge diagram:', error); });
            }
            return;
        }

        const annotation = target.closest('.pdfkommentar-text');
        if (!annotation) return;

        event.preventDefault();

        // Vent kort med navigering til enkeltklikk. Et dobbeltklikk skal i stedet
        // åpne redigering, uten at første klikk rekker å starte navigeringen.
        if (pendingSingleClick) clearTimeout(pendingSingleClick);
        pendingSingleClick = setTimeout(function() {
            pendingSingleClick = null;
            navigateToPdfAnnotation(annotation, false);
        }, 260);
    });

    // Fang dobbeltklikk i capture-fasen. Joplin har egen håndtering av
    // joplin-editable/joplin-source som ellers kan åpne kildekodevinduet.
    // Stopp hendelsen før Joplins håndterere får den, og send kun PDFKommentar-
    // meldingen som åpner vår egen editor i PDF-panelet.
    document.addEventListener('dblclick', function(event) {
        const target = event.target;
        if (!(target instanceof Element)) return;

        const diagram = target.closest('.pdfkommentar-diagram[data-pdfkommentar-id]');
        if (diagram) {
            if (pendingSingleClick) { clearTimeout(pendingSingleClick); pendingSingleClick = null; }
            event.preventDefault();
            event.stopPropagation();
            if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
            const id = diagram.getAttribute('data-pdfkommentar-id');
            const contentScriptId = diagram.getAttribute('data-content-script-id');
            if (!id || !contentScriptId || !window.webviewApi || typeof window.webviewApi.postMessage !== 'function') return;
            window.webviewApi.postMessage(contentScriptId, { type: 'pdfKommentarDiagramEdit', id: id }).catch(function(error) { console.error('PDFKommentar: Kunne ikke åpne diagrameditor:', error); });
            return;
        }

        const annotation = target.closest('.pdfkommentar-text');
        if (!annotation) return;

        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
        }
        if (pendingSingleClick) {
            clearTimeout(pendingSingleClick);
            pendingSingleClick = null;
        }
        navigateToPdfAnnotation(annotation, true);
    }, true);

    // PDF-viseren og Markdown-rendereren kjører i separate webviews.
    // Hent derfor navigeringsforespørsler via den eksisterende content-script-kanalen.
    let markdownScrollPollBusy = false;
    let lastMarkdownScrollRequest = 0;

    async function pollPdfViewerSelection() {
        if (markdownScrollPollBusy || !window.webviewApi ||
            typeof window.webviewApi.postMessage !== 'function') return;

        markdownScrollPollBusy = true;
        try {
            const response = await window.webviewApi.postMessage(
                MARKDOWN_CONTENT_SCRIPT_ID,
                { type: 'getPendingMarkdownScroll' }
            );

            if (!response || !response.pending ||
                !response.requestId || response.requestId === lastMarkdownScrollRequest) return;

            const targetId = String(response.annotationId || '');
            if (!targetId) return;

            const target = Array.from(document.querySelectorAll(
                '.pdfkommentar-text[data-pdfkommentar-id]'
            )).find(function(element) {
                return element.getAttribute('data-pdfkommentar-id') === targetId;
            });

            // Ikke kvitter før blokken finnes: Markdown kan være i ferd med å rendres.
            if (!target || !target.isConnected) return;

            target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
            lastMarkdownScrollRequest = response.requestId;

            await window.webviewApi.postMessage(MARKDOWN_CONTENT_SCRIPT_ID, {
                type: 'acknowledgeMarkdownScroll',
                requestId: response.requestId,
            });
        } catch (error) {
            console.warn('PDFKommentar: Kunne ikke sentrere Markdown-kommentaren:', error);
        } finally {
            markdownScrollPollBusy = false;
        }
    }

    // Moderat polling gjør at forespørsler ikke går tapt hvis Markdown-panelet
    // er midlertidig skjult eller rendres etter at kommentaren ble valgt.
    const markdownScrollPollTimer = setInterval(pollPdfViewerSelection, 350);
    pollPdfViewerSelection();

    document.addEventListener('keydown', function(event) {

        if (
            event.key !== 'Enter' &&
            event.key !== ' '
        ) {
            return;
        }

        const target = event.target;

        if (!(target instanceof Element)) {
            return;
        }

        const annotation = target.closest(
            '.pdfkommentar-text'
        );

        if (!annotation) {
            return;
        }

        event.preventDefault();

        navigateToPdfAnnotation(annotation);
    });

})();

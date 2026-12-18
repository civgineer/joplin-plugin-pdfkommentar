
(function() {
    'use strict';

    const pdfSelect = document.getElementById('pdfSelect');
    const prevPageButton = document.getElementById('prevPage');
    const nextPageButton = document.getElementById('nextPage');
    const zoomOutButton = document.getElementById('zoomOut');
    const zoomInButton = document.getElementById('zoomIn');
    const fitWidthButton = document.getElementById('fitWidth');
    const addCommentButton = document.getElementById('addComment');
    const getPdfTextButton = document.getElementById('getPdfText');
    const ocrLanguageButton = document.getElementById('ocrLanguageButton');
    const ocrLanguageMenu = document.getElementById('ocrLanguageMenu');
    const pasteFormulaButton = document.getElementById('pasteFormula');
    const diagramButton = document.getElementById('diagramButton');
    const pdfSearchButton = document.getElementById('pdfSearchButton');
    const pdfSearchPanel = document.getElementById('pdfSearchPanel');
    const pdfSearchInput = document.getElementById('pdfSearchInput');
    const pdfSearchCount = document.getElementById('pdfSearchCount');
    const pdfSearchPrevButton = document.getElementById('pdfSearchPrev');
    const pdfSearchNextButton = document.getElementById('pdfSearchNext');
    const pdfSearchCloseButton = document.getElementById('pdfSearchClose');

    const pageInfo = document.getElementById('pageInfo');
    const zoomInfo = document.getElementById('zoomInfo');
    const status = document.getElementById('status');

    const pageNumberInput = document.createElement('input');
    pageNumberInput.type = 'number';
    pageNumberInput.min = '1';
    pageNumberInput.step = '1';
    pageNumberInput.className = 'navigationNumberInput';
    pageNumberInput.title = 'Skriv sidenummer og trykk Enter';

    const pageTotal = document.createElement('span');

    pageInfo.replaceChildren(
        pageNumberInput,
        document.createTextNode(' / '),
        pageTotal
    );

    const viewerContainer = document.getElementById('viewerContainer');
    const pagesContainer = document.getElementById('pagesContainer');

    const commentEditor = document.getElementById('commentEditor');
    const commentText = document.getElementById('commentText');
    const saveCommentButton = document.getElementById('saveComment');
    const cancelCommentButton = document.getElementById('cancelComment');

    const editorButtons = document.getElementById('editorButtons');

    // ---------------------------------------------------------
    // Navigasjonsknapper for kommentarer
    // ---------------------------------------------------------

    const commentNavigation = document.createElement('div');
    commentNavigation.id = 'commentNavigation';

    const prevCommentButton = document.createElement('button');
    prevCommentButton.id = 'prevComment';
    prevCommentButton.textContent = '↑';
    prevCommentButton.title = 'Forrige kommentar';

    const commentInfo = document.createElement('span');
    commentInfo.id = 'commentInfo';

    const commentNumberInput = document.createElement('input');
    commentNumberInput.type = 'number';
    commentNumberInput.min = '1';
    commentNumberInput.step = '1';
    commentNumberInput.className = 'navigationNumberInput';
    commentNumberInput.title = 'Skriv kommentarnummer og trykk Enter';

    const commentTotal = document.createElement('span');

    commentInfo.appendChild(commentNumberInput);
    commentInfo.appendChild(document.createTextNode(' / '));
    commentInfo.appendChild(commentTotal);

    const nextCommentButton = document.createElement('button');
    nextCommentButton.id = 'nextComment';
    nextCommentButton.textContent = '↓';
    nextCommentButton.title = 'Neste kommentar';

    commentNavigation.appendChild(prevCommentButton);
    commentNavigation.appendChild(commentInfo);
    commentNavigation.appendChild(nextCommentButton);

    const createPdfLinkButton = document.createElement('button');
    createPdfLinkButton.id = 'createPdfLink';
    createPdfLinkButton.textContent = 'Lenke';
    createPdfLinkButton.title = 'Opprett lenke mellom to områder i PDF-en';

    const crossPdfLinkButton = document.createElement('button');
    crossPdfLinkButton.id = 'crossPdfLinkButton';
    crossPdfLinkButton.type = 'button';
    crossPdfLinkButton.textContent = 'Krysslenke';
    crossPdfLinkButton.title = 'Opprett lenke til et område i et annet Joplin-notat';
    const crossPdfLinkControl = document.createElement('div');
    crossPdfLinkControl.id = 'crossPdfLinkControl';
    const crossPdfLinkHint = document.createElement('span');
    crossPdfLinkHint.id = 'crossPdfLinkHint';
    crossPdfLinkHint.textContent = '';
    crossPdfLinkControl.append(crossPdfLinkButton, crossPdfLinkHint);

    const pdfHistoryNavigation = document.createElement('div');
    pdfHistoryNavigation.id = 'pdfHistoryNavigation';
    const backPdfLinkButton = document.createElement('button');
    backPdfLinkButton.id = 'backPdfLink';
    backPdfLinkButton.textContent = '←';
    backPdfLinkButton.title = 'Forrige plassering i PDF-en';
    backPdfLinkButton.disabled = true;
    const forwardPdfLinkButton = document.createElement('button');
    forwardPdfLinkButton.id = 'forwardPdfLink';
    forwardPdfLinkButton.textContent = '→';
    forwardPdfLinkButton.title = 'Neste plassering i PDF-en';
    forwardPdfLinkButton.disabled = true;
    pdfHistoryNavigation.append(backPdfLinkButton, forwardPdfLinkButton);

    // Dynamiske navigasjonskontroller legges direkte i verktøylinjen,
    // utenfor zoomgruppen, slik at grupperammene forblir ryddige.
    const toolbarParent = document.getElementById('toolbar');
    const zoomControlGroup = document.getElementById('zoomControlGroup');
    toolbarParent.insertBefore(commentNavigation, zoomControlGroup);
    toolbarParent.insertBefore(createPdfLinkButton, zoomControlGroup);
    toolbarParent.insertBefore(crossPdfLinkControl, zoomControlGroup);
    toolbarParent.insertBefore(pdfHistoryNavigation, zoomControlGroup);

    const deleteCommentButton = document.getElementById('deleteComment');
    const importPdfsButton = document.getElementById('importPdfsButton');
    const switchPdfButton = document.getElementById('switchPdfButton');
    const deletePdfButton = document.getElementById('deletePdfButton');
    const uiLanguageButton = document.getElementById('uiLanguageButton');
    const uiLanguageMenu = document.getElementById('uiLanguageMenu');
    if (uiLanguageButton && uiLanguageMenu) {
        const languageOptions = [
            ['en', 'English'], ['da', 'Dansk'], ['de', 'Deutsch'], ['es', 'Español'],
            ['fi', 'Suomi'], ['fr', 'Français'], ['it', 'Italiano'], ['nl', 'Nederlands'],
            ['no', 'Norsk (Bokmål)'], ['pl', 'Polski'], ['pt', 'Português'],
            ['sv', 'Svenska'], ['uk', 'Українська'],
        ];
        let activeLanguage = (document.documentElement.lang || 'en').split('-')[0];
        function renderLanguageMenu() {
            uiLanguageMenu.replaceChildren();
            languageOptions.forEach(function(option) {
                const item = document.createElement('button');
                item.type = 'button';
                item.className = 'uiLanguageOption' + (option[0] === activeLanguage ? ' selected' : '');
                item.textContent = option[1];
                item.dataset.language = option[0];
                item.setAttribute('role', 'menuitemradio');
                item.setAttribute('aria-checked', option[0] === activeLanguage ? 'true' : 'false');
                item.addEventListener('click', async function(event) {
                    event.stopPropagation();
                    const language = option[0];
                    activeLanguage = language;
                    try {
                        if (window.PDFKOMMENTAR_SET_LOCALE) window.PDFKOMMENTAR_SET_LOCALE(language);
                        await sendMessage({ type: 'setUiLanguage', language: language });
                    } catch (error) {
                        console.error('PDFKommentar: Kunne ikke lagre menyspråk:', error);
                    }
                    uiLanguageButton.setAttribute('aria-expanded', 'false');
                    uiLanguageMenu.classList.add('hidden');
                    renderLanguageMenu();
                });
                uiLanguageMenu.appendChild(item);
            });
        }
        renderLanguageMenu();
        uiLanguageButton.setAttribute('aria-haspopup', 'menu');
        uiLanguageButton.setAttribute('aria-expanded', 'false');
        uiLanguageButton.addEventListener('click', function(event) {
            event.stopPropagation();
            const willOpen = uiLanguageMenu.classList.contains('hidden');
            uiLanguageMenu.classList.toggle('hidden', !willOpen);
            uiLanguageButton.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            if (willOpen) {
                const selected = uiLanguageMenu.querySelector('.selected');
                if (selected) selected.focus();
            }
        });
        document.addEventListener('click', function(event) {
            if (!event.target.closest || !event.target.closest('#uiLanguageControl')) {
                uiLanguageMenu.classList.add('hidden');
                uiLanguageButton.setAttribute('aria-expanded', 'false');
            }
        });
        uiLanguageButton.addEventListener('keydown', function(event) {
            if (event.key === 'Escape') {
                uiLanguageMenu.classList.add('hidden');
                uiLanguageButton.setAttribute('aria-expanded', 'false');
            }
        });
    }


    // ---------------------------------------------------------
    // CSS
    // ---------------------------------------------------------

    const editStyle = document.createElement('style');

    editStyle.textContent = `
        html, body {
            height: 100% !important;
            min-height: 0 !important;
            overflow: hidden !important;
        }


        /* Bekreftelsesdialog for sletting – følger Joplins aktive tema */
        .pdfCommentConfirmOverlay {
            position: fixed;
            inset: 0;
            z-index: 100000;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(0, 0, 0, 0.48);
        }

        .pdfCommentConfirmDialog {
            width: min(380px, 100%);
            padding: 20px;
            border: 1px solid var(--panel-border);
            border-radius: 8px;
            background: var(--panel-background);
            color: var(--panel-text);
            box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
            font: inherit;
        }

        .pdfCommentConfirmTitle {
            margin: 0 0 12px;
            color: var(--panel-text);
            font-size: 15px;
            font-weight: 600;
        }

        .pdfCommentConfirmMessage {
            margin: 0 0 20px;
            color: var(--panel-text);
            font-size: 13px;
            line-height: 1.5;
        }

        .pdfCommentConfirmActions {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
        }

        .pdfCommentConfirmActions button {
            min-width: 76px;
            min-height: 30px;
            padding: 5px 12px;
            border: 1px solid var(--panel-input-border);
            border-radius: 4px;
            background: var(--panel-input-background);
            color: var(--panel-text);
            cursor: pointer;
            font: inherit;
        }

        .pdfCommentConfirmActions button:hover {
            filter: brightness(0.94);
        }

        .pdfCommentConfirmActions .pdfCommentConfirmYes {
            border-color: #a52b2b;
            background: #b52d2d;
            color: #fff;
        }

        .pdfCommentConfirmActions .pdfCommentConfirmYes:hover {
            background: #922323;
        }
        .pdfImportOverlay {
            position: fixed;
            inset: 0;
            z-index: 100001;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 18px;
            background: rgba(0, 0, 0, 0.48);
        }
        .pdfImportDialog {
            display: flex;
            flex-direction: column;
            width: min(820px, 100%);
            max-height: min(680px, 92vh);
            padding: 20px;
            border: 1px solid var(--panel-border);
            border-radius: 8px;
            background: var(--panel-background);
            color: var(--panel-text);
            box-shadow: 0 8px 28px rgba(0,0,0,.35);
            font: inherit;
        }
        .pdfImportTitle { margin: 0 0 14px; font-size: 15px; font-weight: 600; }
        .pdfImportColumns { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; min-height: 250px; flex: 1 1 auto; }
        .pdfImportColumn { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
        .pdfImportColumnTitle { margin: 0 0 7px; font-size: 12px; font-weight: 600; }
        .pdfImportList { flex: 1 1 auto; min-height: 180px; overflow: auto; border: 1px solid var(--panel-border); border-radius: 5px; background: var(--panel-input-background); }
        .pdfImportRow { display: flex; width: 100%; align-items: center; gap: 5px; padding: 5px 8px; border: 0; border-radius: 0; background: transparent; color: var(--panel-text); text-align: left; cursor: pointer; font: inherit; font-size: 12px; }
        .pdfImportRow:hover { background: color-mix(in srgb, var(--panel-text) 8%, transparent); }
        .pdfImportRow.selected { background: color-mix(in srgb, var(--panel-text) 14%, transparent); font-weight: 600; }
        .pdfImportCaret { width: 13px; flex: 0 0 13px; opacity: .75; }
        .pdfImportEmpty { padding: 10px; color: var(--panel-text); opacity: .7; font-size: 12px; }
        .pdfImportFolderLine { display: flex; align-items: center; gap: 8px; margin-top: 12px; min-width: 0; }
        .pdfImportFolderPath { overflow: hidden; flex: 1 1 auto; color: var(--panel-text); opacity: .8; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
        .pdfImportRecursiveLine { display: inline-flex; align-items: center; align-self: flex-start; gap: 7px; margin-top: 9px; color: var(--panel-text); font-size: 12px; cursor: pointer; }
        .pdfImportRecursiveLine input { margin: 0; accent-color: #718b72; cursor: pointer; }
        .pdfImportActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 16px; }
        .pdfImportNoteName { flex: 1 1 220px; min-width: 160px; min-height: 30px; box-sizing: border-box; padding: 5px 8px; border: 1px solid var(--panel-input-border); border-radius: 4px; background: var(--panel-input-background); color: var(--panel-text); font: inherit; font-size: 12px; }
        .pdfImportDialog button { min-height: 30px; padding: 5px 12px; border: 1px solid var(--panel-input-border); border-radius: 4px; background: var(--panel-input-background); color: var(--panel-text); cursor: pointer; font: inherit; font-size: 12px; }
        .pdfImportDialog button:hover:not(:disabled) { filter: brightness(.94); }
        .pdfImportDialog button:disabled { opacity: .45; cursor: default; }
        .pdfImportDialog .pdfImportLinkStyle { border: 1px solid #8a9098; background: #e5e7eb; color: #30343a; font-weight: 600; }
        .pdfImportDialog .pdfImportLinkStyle:hover:not(:disabled) { background: rgba(167, 155, 123, 0.25); }
        .pdfReplaceDialog { width: min(560px, 100%); }
        .pdfReplaceList { min-height: 220px; max-height: 48vh; }
        .pdfImportDialog .pdfReplaceAction {
            border: 1px solid #c59b43;
            background: linear-gradient(135deg, #f5d77b 0%, #8db4dc 48%, #3979b5 100%);
            color: #17283b;
            font-weight: 700;
        }
        .pdfImportDialog .pdfReplaceAction:hover:not(:disabled) { filter: brightness(1.07); }
        .pdfImportStatus { min-height: 17px; margin-top: 8px; color: var(--panel-text); font-size: 11px; }
        @media (max-width: 620px) { .pdfImportColumns { grid-template-columns: 1fr; } .pdfImportDialog { max-height: 96vh; } }

        #app {
            display: flex !important;
            flex-direction: column !important;
            height: 100% !important;
            min-height: 0 !important;
            overflow: hidden !important;
        }

        #viewerContainer {
            display: block !important;
            position: relative !important;
            flex: 1 1 0 !important;
            height: 1px !important;
            min-height: 0 !important;
            min-width: 0 !important;
            width: 100% !important;
            overflow-x: auto !important;
            overflow-y: auto !important;
            overscroll-behavior: contain;
            scroll-behavior: auto;
            -webkit-overflow-scrolling: touch;
            text-align: center;
        }

        #pagesContainer {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 16px;
            width: max-content !important;
            min-width: 100% !important;
            margin: 0 !important;
        }

        .pageWrapper {
            position: relative;
            display: block;
            flex: none;
            line-height: 0;
            background: white;
            box-shadow: 0 2px 8px rgba(0,0,0,0.35);
            margin-left: auto;
            margin-right: auto;
        }

        .pageWrapper {
            position: relative;
            display: block;
            flex: none;
            line-height: 0;
            background: white;
            box-shadow: 0 2px 8px rgba(0,0,0,0.35);
        }

        .pdfCanvas {
            display: block;
            background: white;
        }

        .annotationLayer {
            position: absolute;
            inset: 0;
            pointer-events: none;
        }

        .diagramAreaBox {
            position: absolute; border: 2px solid #a995c8; background: rgba(177, 153, 211, 0.23);
            box-sizing: border-box; pointer-events: auto; cursor: pointer;
        }
        .diagramAreaBox.selected { border: 3px solid #80649f; background: rgba(177, 153, 211, 0.30); z-index: 5; }

        .annotationBox {
            position: absolute;
            border: 2px solid #e0a000;
            background: rgba(255, 205, 65, 0.28);
            pointer-events: auto;
            cursor: pointer;
            box-sizing: border-box;
        }

        .annotationBox:hover {
            background: rgba(167, 155, 123, 0.25);
            border-color: #b87900;
        }

        .annotationBox.selected {
            border: 3px solid #e07800;
            background: rgba(255, 190, 50, 0.30);
            z-index: 5;
        }

        .annotationBox.mathFormulaBox {
            border-color: #2584d8;
            background: rgba(45, 145, 235, 0.20);
        }

        .annotationBox.mathFormulaBox:hover {
            border-color: #1266b2;
            background: rgba(167, 155, 123, 0.25);
        }

        .annotationBox.mathFormulaBox.selected {
            border: 3px solid #1266b2;
            background: rgba(45, 145, 235, 0.28);
        }

        .annotationBox.editing {
            cursor: move;
        }

        .annotationBox.pending {
            border-style: dashed;
        }

        .annotationHandle {
            position: absolute;
            width: 10px;
            height: 10px;
            background: #ffffff;
            border: 2px solid #e07800;
            border-radius: 2px;
            z-index: 10;
            pointer-events: auto;
        }

        .annotationHandle.nw {
            left: -6px;
            top: -6px;
            cursor: nwse-resize;
        }

        .annotationHandle.n {
            left: calc(50% - 5px);
            top: -6px;
            cursor: ns-resize;
        }

        .annotationHandle.ne {
            right: -6px;
            top: -6px;
            cursor: nesw-resize;
        }

        .annotationHandle.e {
            right: -6px;
            top: calc(50% - 5px);
            cursor: ew-resize;
        }

        .annotationHandle.se {
            right: -6px;
            bottom: -6px;
            cursor: nwse-resize;
        }

        .annotationHandle.s {
            left: calc(50% - 5px);
            bottom: -6px;
            cursor: ns-resize;
        }

        .annotationHandle.sw {
            left: -6px;
            bottom: -6px;
            cursor: nesw-resize;
        }

        .annotationHandle.w {
            left: -6px;
            top: calc(50% - 5px);
            cursor: ew-resize;
        }

        .selectionRect {
            position: absolute;
            border: 2px dashed #e07800;
            background: rgba(255, 190, 50, 0.25);
            pointer-events: none;
        }

        .selectionRect.diagramSelection { border-color: #a995c8; background: rgba(177, 153, 211, 0.23); }

        .selectionRect.mathSelection {
            border-color: #2584d8;
            background: rgba(45, 145, 235, 0.20);
        }

        .pageWrapper.mathDrawing .pdfCanvas {
            cursor: crosshair;
        }

        .pageWrapper.drawing .pdfCanvas {
            cursor: crosshair;
        }

        #commentNavigation {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 2px 5px;
            margin: 0 3px;
            border: 1px solid #6551a5;
            border-radius: 6px;
            background: rgba(101, 81, 165, 0.10);
        }

        .pdfAreaLink.selected { border: 3px solid #e07800 !important; background: rgba(255,190,50,.30) !important; z-index: 12 !important; }
        .pdfAreaLink.editing { cursor: move !important; }
        .pdfLinkSelection { background: rgba(110,110,110,.22) !important; border: 1px dashed #555 !important; }
        .pdfLinkTargetPreview { pointer-events:none; }
        #commentNavigation button {
            min-height: 28px;
            padding: 3px 7px;
            border: 1px solid #6551a5;
            border-radius: 4px;
            background: #6551a5;
            color: white;
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
        }

        #commentNavigation button:hover:not(:disabled) {
            background: rgba(167, 155, 123, 0.25);
            color: #30343a;
        }

        #commentNavigation button:disabled {
            opacity: 0.35;
            cursor: default;
        }

        #commentNavigation #prevComment,
        #commentNavigation #nextComment {
            min-width: 27px;
            padding: 3px 5px;
            font-size: 16px;
        }
        #createPdfLink {
            margin-left: 5px;
            min-height: 28px;
            padding: 3px 9px;
            border: 1px solid #8a9098;
            border-radius: 4px;
            background: #e5e7eb;
            color: #30343a;
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
        }
        #createPdfLink:hover:not(:disabled) { background: rgba(167, 155, 123, 0.25); }
        #createPdfLink.active { background: #c7ccd2; border-color: #737b85; }
        #crossPdfLinkControl { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; margin-left: 3px; gap: 1px; }
        #crossPdfLinkButton { min-height: 28px; padding: 3px 9px; border: 1px solid #9b8a32; border-radius: 4px; background: #f4e7a2; color: #3f3510; font-size: 11px; font-weight: 600; cursor: pointer; }
        #crossPdfLinkButton.active { background: #ffd84d; border-color: #b38b00; color: #2f2600; box-shadow: 0 0 0 1px rgba(179,139,0,.25); }
        #crossPdfLinkButton:hover:not(:disabled) { background: #ffe681; }
        #crossPdfLinkHint { max-width: 160px; color: #8a6b00; font-size: 9px; line-height: 10px; text-align: center; white-space: nowrap; }
        #pdfHistoryNavigation {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            margin: 0 5px;
            padding: 2px 5px;
            border: 1px solid #25834a;
            border-radius: 6px;
            background: rgba(37,131,74,.10);
        }
        #pdfHistoryNavigation button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
            min-width: 29px;
            min-height: 28px;
            padding: 0 7px 1px;
            line-height: 1;
            vertical-align: middle;
            border: 1px solid #25834a;
            border-radius: 4px;
            background: #25834a;
            color: white;
            font-size: 17px;
            font-weight: 700;
            cursor: pointer;
        }
        #pdfHistoryNavigation button:hover:not(:disabled) { background: rgba(167, 155, 123, 0.25); color: #30343a; }
        #pdfHistoryNavigation button:disabled { opacity: .35; cursor: default; }

        #commentInfo {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 3px;
            min-width: 55px;
            text-align: center;
            color: #6551a5;
            font-size: 12px;
            font-weight: bold;
            white-space: nowrap;
        }

        .navigationNumberInput {
            width: 42px;
            min-width: 42px;
            height: 24px;
            padding: 2px;
            border: 1px solid #62666d;
            border-radius: 4px;
            background: color-mix(in srgb, var(--panel-background) 88%, #ffffff 12%);
            color: var(--panel-text);
            text-align: center;
            font-size: 12px;
            font-weight: bold;
            box-sizing: border-box;
        }

        .navigationNumberInput:focus {
            outline: 2px solid #6551a5;
            border-color: #6551a5;
        }

        .navigationNumberInput::-webkit-inner-spin-button,
        .navigationNumberInput::-webkit-outer-spin-button {
            -webkit-appearance: none;
            margin: 0;
        }

        .navigationNumberInput[type="number"] {
            -moz-appearance: textfield;
        }

        #deleteComment:not(:disabled) {
            background: #b52d2d;
            color: white;
            border-color: #8d2020;
            cursor: pointer;
        }

        #deleteComment:not(:disabled):hover {
            background: #922323;
            color: white;
        }

        #deleteComment:disabled {
            background: var(--panel-input-background);
            color: var(--panel-muted-text);
            border-color: var(--panel-input-border);
            opacity: 0.65;
            cursor: not-allowed;
        }
        #deleteComment:disabled {
            background: var(--panel-input-background);
            color: var(--panel-muted-text);
            border-color: var(--panel-input-border);
            opacity: 0.65;
            cursor: not-allowed;
        }

        /* Ensartet høyde på alle hovedkontroller og grupper i verktøylinjen */
        #toolbar > button,
        #toolbar > select,
        #toolbar > .nightModeButton,
        #toolbar > .toolbarControlGroup,
        #toolbar > #commentNavigation,
        #toolbar > #pdfHistoryNavigation {
            box-sizing: border-box;
            height: 32px;
            min-height: 32px;
            max-height: 32px;
            align-self: center;
        }

        #toolbar > button,
        #toolbar > select {
            padding-top: 3px;
            padding-bottom: 3px;
            line-height: 1.15;
        }

        #toolbar > .toolbarControlGroup {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 2px;
            padding: 2px;
            overflow: visible;
        }

        #toolbar > .toolbarControlGroup > button,
        #toolbar > .toolbarControlGroup #ocrLanguageButton {
            box-sizing: border-box;
            height: 24px;
            min-height: 24px;
            max-height: 24px;
            padding: 2px 6px;
            line-height: 1.1;
            font-size: 12px;
            white-space: nowrap;
        }

        #toolbar > .toolbarControlGroup > span,
        #toolbar > .toolbarControlGroup #pageInfo,
        #toolbar > .toolbarControlGroup #zoomInfo {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            height: 24px;
            min-height: 24px;
            line-height: 1;
            font-size: 11px;
        }

        #toolbar > #pageNavigationGroup .navigationNumberInput {
            width: 36px;
            min-width: 36px;
            height: 21px;
            min-height: 21px;
            padding: 1px;
            font-size: 11px;
        }

        #toolbar > #zoomControlGroup #fitWidth {
            padding-left: 6px;
            padding-right: 6px;
        }

        #toolbar > #ocrControlGroup #ocrLanguageControl {
            display: inline-flex;
            align-items: center;
            height: 24px;
        }

        #toolbar > #commentNavigation,
        #toolbar > #pdfHistoryNavigation {
            box-sizing: border-box;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 3px;
            padding: 2px 4px;
            margin: 0;
            overflow: visible;
        }

        #toolbar > #commentNavigation button,
        #toolbar > #pdfHistoryNavigation button {
            box-sizing: border-box;
            height: 24px;
            min-height: 24px;
            max-height: 24px;
            padding: 2px 6px;
            line-height: 1;
            font-size: 12px;
        }

        #toolbar > #commentNavigation #prevComment,
        #toolbar > #commentNavigation #nextComment {
            min-width: 25px;
            padding: 1px 4px;
            font-size: 14px;
        }

        #toolbar > #commentNavigation #commentInfo {
            height: 24px;
            min-height: 24px;
            gap: 2px;
            font-size: 11px;
        }

        #toolbar > #commentNavigation .navigationNumberInput {
            width: 34px;
            min-width: 34px;
            height: 21px;
            min-height: 21px;
            padding: 1px;
            font-size: 11px;
        }

        #toolbar > #pdfHistoryNavigation button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 25px;
            padding: 0 5px 1px;
            line-height: 1;
            font-size: 15px;
        }

        #toolbar > #createPdfLink {
            font-size: 12px;
            padding-left: 9px;
            padding-right: 9px;
        }

        /* Felles visuell standard for knapper og kommentarer */
        :root {
            --pdfk-text-bg: rgba(205, 174, 91, 0.17);
            --pdfk-text-border: rgba(174, 137, 55, 0.54);
            --pdfk-extracted-bg: rgba(112, 169, 128, 0.18);
            --pdfk-extracted-border: rgba(76, 137, 96, 0.55);
            --pdfk-math-bg: rgba(113, 151, 193, 0.18);
            --pdfk-math-border: rgba(77, 121, 170, 0.55);
        }

        button, select,
        .toolbarControlGroup,
        #ocrLanguageMenu,
        #commentNavigation,
        #pdfHistoryNavigation {
            border-radius: 4px;
        }
        button, select { border-width: 1px; }
        #ocrLanguageMenu button, .pdfImportRow { border: 1px solid transparent; border-radius: 4px; }

        .annotationBox,
        .annotationBox.selected,
        .annotationBox.mathFormulaBox,
        .annotationBox.mathFormulaBox.selected,
        .annotationBox.extractedTextBox,
        .annotationBox.extractedTextBox.selected,
        .pdfAreaLink,
        .pdfAreaLink.selected {
            border-width: 1px !important;
            border-style: solid !important;
            border-radius: 4px !important;
        }
        .annotationBox {
            border-color: var(--pdfk-text-border);
            background: var(--pdfk-text-bg);
        }
        .annotationBox:hover {
            border-color: color-mix(in srgb, var(--pdfk-text-border) 82%, #000 18%);
            background: color-mix(in srgb, var(--pdfk-text-bg) 82%, #000 18%);
        }
        .annotationBox.extractedTextBox {
            border-color: var(--pdfk-extracted-border);
            background: var(--pdfk-extracted-bg);
        }
        .annotationBox.extractedTextBox:hover {
            border-color: color-mix(in srgb, var(--pdfk-extracted-border) 82%, #000 18%);
            background: color-mix(in srgb, var(--pdfk-extracted-bg) 82%, #000 18%);
        }
        .annotationBox.mathFormulaBox {
            border-color: var(--pdfk-math-border);
            background: var(--pdfk-math-bg);
        }
        .annotationBox.mathFormulaBox:hover {
            border-color: color-mix(in srgb, var(--pdfk-math-border) 82%, #000 18%);
            background: color-mix(in srgb, var(--pdfk-math-bg) 82%, #000 18%);
        }
        #toolbar #addComment { background: var(--pdfk-text-bg); border-color: var(--pdfk-text-border); }
        #toolbar #getPdfText, #toolbar #ocrLanguageButton { background: var(--pdfk-extracted-bg); border-color: var(--pdfk-extracted-border); }
        #toolbar #pasteFormula { background: var(--pdfk-math-bg); border-color: var(--pdfk-math-border); }
        #commentNavigation button { border-color: var(--pdfk-text-border); }
        #pdfHistoryNavigation button { border-color: var(--pdfk-extracted-border); }
        #commentNavigation button:hover:not(:disabled) {
            background: color-mix(in srgb, var(--pdfk-text-bg) 82%, #000 18%);
            border-color: color-mix(in srgb, var(--pdfk-text-border) 82%, #000 18%);
            color: white;
        }
        #pdfHistoryNavigation button:hover:not(:disabled) {
            background: color-mix(in srgb, var(--pdfk-extracted-bg) 82%, #000 18%);
            border-color: color-mix(in srgb, var(--pdfk-extracted-border) 82%, #000 18%);
            color: white;
        }
        #createPdfLink, .pdfImportDialog .pdfImportLinkStyle { border-radius: 4px; }

        /* Felles fargevariabler beholdes for tema og tester. De brukes ikke som
           tvungen bakgrunn på alle knapper, fordi hver knappetype har egen farge. */
        :root {
            --pdfk-button-bg: #e8ebef;
            --pdfk-button-border: #aeb7c2;
            --pdfk-button-text: #26313b;
            --pdfk-button-hover: #d9e0e7;
            --pdfk-button-active-bg: #d3dce6;
            --pdfk-button-active-border: #8493a3;
        }
        /* Aktiv verktøylinjeknapp bruker felles aktivfarge. */
        #toolbar button.active,
        #toolbar button[aria-pressed="true"],
        .pdfCommentConfirmActions button.active,
        .pdfImportDialog button.active,
        #pdfkDiagramOverlay button.active,
        #pdfkDiagramOverlay button[aria-pressed="true"] {
            background: var(--pdfk-button-active-bg);
            border-color: var(--pdfk-button-active-border);
        }
        /* Ensartet høyde og vertikal justering i hele verktøylinjen. */
        #toolbar button,
        .pdfCommentConfirmActions button,
        .pdfImportDialog button:not(.pdfImportRow),
        #pdfkDiagramOverlay button {
            box-sizing: border-box;
            height: 30px;
            min-height: 30px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: background-color 120ms ease, border-color 120ms ease;
        }
        #toolbar button:disabled,
        .pdfCommentConfirmActions button:disabled,
        .pdfImportDialog button:disabled,
        #pdfkDiagramOverlay button:disabled {
            opacity: .42;
            cursor: default;
        }
        /* Krysslenke skal alltid ha mørk tekst, også i nattmodus. */
        #toolbar #crossPdfLinkButton,
        #toolbar #crossPdfLinkButton:hover:not(:disabled),
        #toolbar #crossPdfLinkButton.active {
            color: #26313b !important;
        }
        #crossPdfLinkHint { color: var(--pdfk-button-text) !important; }

        /* Nøytrale kontroller følger Joplins aktive tema (lys/mørk). */
        :root {
            --pdfk-ui-bg: var(--panel-background);
            --pdfk-ui-input-bg: var(--panel-input-background);
            --pdfk-ui-border: var(--panel-input-border, var(--panel-border));
            --pdfk-ui-text: var(--panel-text);
            --pdfk-ui-hover: color-mix(in srgb, var(--panel-text) 9%, var(--panel-input-background));
            --pdfk-ui-active: color-mix(in srgb, var(--panel-text) 16%, var(--panel-input-background));
        }

        /* Vanlige verktøylinjeknapper og valg får samme nøytrale stil som Joplin. */
        #toolbar > button:not(#addComment):not(#getPdfText):not(#pasteFormula):not(#deleteComment):not(#crossPdfLinkButton),
        #toolbar > .toolbarControlGroup button:not(#ocrLanguageButton),
        #toolbar > select,
        #createPdfLink,
        .pdfCommentConfirmActions button:not(.pdfCommentConfirmYes),
        .pdfImportDialog button:not(.pdfImportRow):not(.pdfImportLinkStyle):not(.pdfReplaceAction),
        #pdfkDiagramOverlay button:not(.pdfk-colored-button) {
            background: var(--pdfk-ui-input-bg);
            border-color: var(--pdfk-ui-border);
            color: var(--pdfk-ui-text);
        }

        #toolbar > button:not(#addComment):not(#getPdfText):not(#pasteFormula):not(#deleteComment):not(#crossPdfLinkButton):hover:not(:disabled),
        #toolbar > .toolbarControlGroup button:not(#ocrLanguageButton):hover:not(:disabled),
        #toolbar > select:hover:not(:disabled),
        #createPdfLink:hover:not(:disabled),
        .pdfCommentConfirmActions button:not(.pdfCommentConfirmYes):hover:not(:disabled),
        .pdfImportDialog button:not(.pdfImportRow):not(.pdfImportLinkStyle):not(.pdfReplaceAction):hover:not(:disabled),
        #pdfkDiagramOverlay button:not(.pdfk-colored-button):hover:not(:disabled) {
            background: var(--pdfk-ui-hover);
            border-color: var(--pdfk-ui-border);
            color: var(--pdfk-ui-text);
        }

        /* Alle nedtrekksmenyer og menyvalg følger også Joplins aktive tema. */
        #ocrLanguageMenu,
        #uiLanguageMenu {
            background: var(--pdfk-ui-bg) !important;
            color: var(--pdfk-ui-text) !important;
            border: 1px solid var(--panel-border) !important;
            box-shadow: 0 5px 18px rgba(0, 0, 0, .22);
        }
        #ocrLanguageMenu button,
        #uiLanguageMenu button {
            background: transparent !important;
            color: var(--pdfk-ui-text) !important;
            border-color: transparent !important;
        }
        #ocrLanguageMenu button:hover,
        #uiLanguageMenu button:hover,
        #ocrLanguageMenu button.selected,
        #uiLanguageMenu button.selected {
            background: var(--pdfk-ui-hover) !important;
            color: var(--pdfk-ui-text) !important;
        }
        #ocrLanguageMenu button[aria-checked="true"],
        #uiLanguageMenu button[aria-checked="true"] {
            background: var(--pdfk-ui-active) !important;
        }

        /* Menyknapper og felt inne i dialoger bruker Joplin-fargene. */
        .pdfImportDialog,
        .pdfCommentConfirmDialog {
            background: var(--pdfk-ui-bg);
            color: var(--pdfk-ui-text);
            border-color: var(--panel-border);
        }
        .pdfImportDialog input:not([type="checkbox"]),
        .pdfImportDialog select,
        .pdfImportDialog textarea {
            background: var(--pdfk-ui-input-bg);
            color: var(--pdfk-ui-text);
            border-color: var(--pdfk-ui-border);
        }

        /* Ikoner, piler, PDF-velger og innstillinger skal ha samme nøytrale
           overflate som Joplin-vinduet. Fargekodede handlingsknapper berøres ikke. */
        #toolbar #crossPdfLinkButton,
        #toolbar #uiLanguageControl #uiLanguageButton,
        #toolbar #pdfSelect,
        #toolbar #pageNavigationGroup > button,
        #toolbar #zoomControlGroup > button,
        #toolbar #commentNavigation > button,
        #toolbar #pdfHistoryNavigation > button,
        #toolbar #pdfSearchButton,
        #pdfSearchPanel > button {
            background: var(--pdfk-ui-input-bg) !important;
            color: var(--pdfk-ui-text) !important;
            border: 1px solid var(--pdfk-ui-border) !important;
            box-shadow: none !important;
        }

        #toolbar #crossPdfLinkButton:hover:not(:disabled),
        #toolbar #uiLanguageControl #uiLanguageButton:hover:not(:disabled),
        #toolbar #pdfSelect:hover:not(:disabled),
        #toolbar #pageNavigationGroup > button:hover:not(:disabled),
        #toolbar #zoomControlGroup > button:hover:not(:disabled),
        #toolbar #commentNavigation > button:hover:not(:disabled),
        #toolbar #pdfHistoryNavigation > button:hover:not(:disabled),
        #toolbar #pdfSearchButton:hover:not(:disabled),
        #pdfSearchPanel > button:hover:not(:disabled) {
            background: var(--pdfk-ui-hover) !important;
            color: var(--pdfk-ui-text) !important;
            border-color: var(--pdfk-ui-border) !important;
        }

        #toolbar #crossPdfLinkButton.active,
        #toolbar #pageNavigationGroup > button.active,
        #toolbar #zoomControlGroup > button.active,
        #toolbar #commentNavigation > button.active,
        #toolbar #pdfHistoryNavigation > button.active {
            background: var(--pdfk-ui-active) !important;
            color: var(--pdfk-ui-text) !important;
            border-color: var(--pdfk-ui-border) !important;
        }

        /* Native PDF-nedtrekksliste bruker også riktig lys-/mørk fargepalett. */
        #toolbar #pdfSelect {
            color-scheme: light dark;
            appearance: auto;
        }
        #toolbar #pdfSelect option {
            background: var(--pdfk-ui-bg) !important;
            color: var(--pdfk-ui-text) !important;
        }

        #toolbar #uiLanguageControl #uiLanguageButton {
            font: inherit;
            line-height: 1;
        }
        #toolbar #pdfSearchButton svg {
            stroke: currentColor !important;
            color: inherit !important;
        }
        #toolbar #pdfSearchButton svg path,
        #toolbar #pdfSearchButton svg circle {
            stroke: currentColor !important;
        }

        /* Mørk/lys, søk og språk: identisk knapp- og symbolstørrelse. */
        #toolbar > .nightModeButton,
        #toolbar #pdfSearchButton,
        #toolbar #uiLanguageControl #uiLanguageButton {
            box-sizing: border-box !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            width: 32px !important;
            min-width: 32px !important;
            max-width: 32px !important;
            height: 32px !important;
            min-height: 32px !important;
            max-height: 32px !important;
            padding: 0 !important;
            flex: 0 0 32px !important;
            line-height: 1 !important;
        }
        #toolbar > .nightModeButton .nightModeText,
        #toolbar > .nightModeButton .dayModeText,
        #toolbar #uiLanguageControl #uiLanguageButton {
            font-size: 17px !important;
            line-height: 17px !important;
        }
        #toolbar #pdfSearchButton svg {
            width: 17px !important;
            min-width: 17px !important;
            height: 17px !important;
            min-height: 17px !important;
            flex: 0 0 17px !important;
        }
    `;

    document.head.appendChild(editStyle);

    fitWidthButton.textContent = 'Tilpass bredde';
    fitWidthButton.title = 'Tilpass PDF-siden til vindusbredden';

    // ---------------------------------------------------------
    // Tilstand
    // ---------------------------------------------------------

    let pdfDocument = null;
    let loadedPdfIndex = null;
    let currentNoteId = null;
    let loadedPdfPath = null;
    let pdfListRefreshPromise = null;
    let pdfListRefreshGeneration = 0;
    let pdfOpenGeneration = 0;
    let activePdfJsLoadingTask = null;
    let currentPage = 1;
    let pageNavigationInProgress = false;
    let scale = 1.0;
    let loading = false;

    let annotations = [];
    let areaLinks = [];
    let crossLinks = [];
    let crossLinkMode = false;
    let crossLinkPhase = 0;
    let diagramAreas = [];
    let linkMode = false;
    let linkPhase = 0;
    let linkEditId = null;
    let selectedAreaLinkId = null;
    let pendingLinkSource = null;
    let pdfNavigationHistory = [];
    let pdfNavigationHistoryIndex = -1;
    let navigationSaveTimer = null;
    let suppressNavigationHistory = false;
    let suppressInitialPdfPositionSave = false;
    let initialPdfPositionSaveTimer = null;
    let navigationHistoryDocumentId = null;
    let activePdfNoteId = null;
    let pendingAnnotation = null;

    let drawingMode = false;
    let diagramDrawingMode = false;
    let textSelectionMode = false;
    let mathMode = false;
    let pendingClipboardLatex = '';
    let drawingStart = null;
    let selectionElement = null;

    let selectedAnnotationId = null;
    let hoveredAnnotationId = null;
    let selectedDiagramId = null;
    let selectedDiagramDocumentId = null;
    let selectedDiagramNoteId = null;
    let originalAnnotation = null;

    let pointerInteraction = null;

    let pageViews = [];

    // Søk i eksisterende PDF-tekst (ingen OCR).
    let pdfSearchIndex = [];
    let pdfSearchMatches = [];
    let pdfSearchCurrentIndex = -1;
    let pdfSearchGeneration = 0;

    let scrollUpdatePending = false;
    let renderingGeneration = 0;
    let pageLayoutsPromise = null;

    let zoomWheelTimer = null;
    let pendingWheelZoom = 0;

    function clearPdfSearchHighlights() {
        pageViews.forEach(function(view) {
            if (!view || !view.wrapper) return;
            view.wrapper.querySelectorAll('.pdfSearchHighlight').forEach(function(node) {
                node.remove();
            });
        });
    }

    function updatePdfSearchControls() {
        const hasDocument = !!pdfDocument;
        pdfSearchButton.disabled = !hasDocument || pdfSearchIndex.length === 0;
        pdfSearchInput.disabled = pdfSearchIndex.length === 0;
        const count = pdfSearchMatches.length;
        pdfSearchCount.textContent = count
            ? (pdfSearchCurrentIndex + 1) + ' / ' + count
            : '0 / 0';
        pdfSearchPrevButton.disabled = count < 2;
        pdfSearchNextButton.disabled = count < 2;
    }

    function clearPdfSearchState() {
        pdfSearchGeneration++;
        pdfSearchIndex = [];
        pdfSearchMatches = [];
        pdfSearchCurrentIndex = -1;
        pdfSearchInput.value = '';
        pdfSearchPanel.classList.add('hidden');
        clearPdfSearchHighlights();
        updatePdfSearchControls();
    }

    async function buildPdfSearchIndex(documentForSearch) {
        const generation = ++pdfSearchGeneration;
        pdfSearchIndex = [];
        pdfSearchMatches = [];
        pdfSearchCurrentIndex = -1;
        updatePdfSearchControls();

        try {
            for (let pageNumber = 1; pageNumber <= documentForSearch.numPages; pageNumber++) {
                if (generation !== pdfSearchGeneration || documentForSearch !== pdfDocument) return;
                const page = await documentForSearch.getPage(pageNumber);
                const content = await page.getTextContent();
                const items = (content.items || []).filter(function(item) {
                    return item && typeof item.str === 'string' && item.str.trim();
                });
                if (items.length) {
                    pdfSearchIndex.push({ pageNumber: pageNumber, items: items });
                }
            }

            if (generation !== pdfSearchGeneration || documentForSearch !== pdfDocument) return;
            updatePdfSearchControls();
            if (!pdfSearchIndex.length) {
                pdfSearchButton.disabled = true;
                pdfSearchButton.title = 'PDF-en inneholder ikke søkbar tekst';
            } else {
                pdfSearchButton.title = 'Søk i PDF';
            }
        } catch (error) {
            if (generation !== pdfSearchGeneration) return;
            console.warn('PDFKommentar: Kunne ikke bygge søkeindeks for PDF:', error);
            pdfSearchIndex = [];
            updatePdfSearchControls();
        }
    }

    function findPdfSearchMatches(query) {
        clearPdfSearchHighlights();
        pdfSearchMatches = [];
        pdfSearchCurrentIndex = -1;
        const needle = String(query || '').trim().toLocaleLowerCase();
        if (!needle) {
            updatePdfSearchControls();
            return;
        }

        pdfSearchIndex.forEach(function(pageEntry) {
            pageEntry.items.forEach(function(item) {
                const text = String(item.str || '');
                const lower = text.toLocaleLowerCase();
                let from = 0;
                while (from <= lower.length - needle.length) {
                    const at = lower.indexOf(needle, from);
                    if (at < 0) break;
                    pdfSearchMatches.push({
                        pageNumber: pageEntry.pageNumber,
                        item: item,
                        offset: at,
                        length: needle.length,
                    });
                    from = at + Math.max(1, needle.length);
                }
            });
        });
        updatePdfSearchControls();
        if (pdfSearchMatches.length) {
            pdfSearchCurrentIndex = 0;
            updatePdfSearchControls();
            showPdfSearchMatch(0);
        }
    }

    async function showPdfSearchMatch(index) {
        if (!pdfSearchMatches.length || !pdfDocument) return;
        pdfSearchCurrentIndex = (index + pdfSearchMatches.length) % pdfSearchMatches.length;
        const match = pdfSearchMatches[pdfSearchCurrentIndex];
        const view = getPageView(match.pageNumber);
        if (!view) return;

        clearPdfSearchHighlights();
        try {
            if (pageLayoutsPromise) await pageLayoutsPromise;
            if (!pdfDocument || !view.wrapper.isConnected) return;
            if (!view.rendered) {
                await renderPageView(view, pdfDocument, scale, renderingGeneration);
            }
            const item = match.item;
            const transform = window.pdfjsLib.Util.transform(view.viewport.transform, item.transform);
            const fontHeight = Math.max(8, Math.hypot(transform[2], transform[3]));
            const fullWidth = Math.max(4, Number(item.width || 0) * scale);
            const fractionStart = item.str.length ? match.offset / item.str.length : 0;
            const fractionWidth = item.str.length ? match.length / item.str.length : 1;
            const rect = document.createElement('div');
            rect.className = 'pdfSearchHighlight';
            rect.style.left = (transform[4] + fullWidth * fractionStart) + 'px';
            rect.style.top = (transform[5] - fontHeight) + 'px';
            rect.style.width = Math.max(5, fullWidth * fractionWidth) + 'px';
            rect.style.height = (fontHeight * 1.2) + 'px';
            view.wrapper.appendChild(rect);

            currentPage = match.pageNumber;
            updatePageInfo();
            const containerRect = viewerContainer.getBoundingClientRect();
            const pageRect = view.wrapper.getBoundingClientRect();
            const targetTop = pageRect.top - containerRect.top + viewerContainer.scrollTop - 24;
            viewerContainer.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
            updatePdfSearchControls();
        } catch (error) {
            console.warn('PDFKommentar: Kunne ikke vise søketreff:', error);
        }
    }

    function normalizePdfPath(path) {
        return String(path || '')
            .replace(/\\/g, '/')
            .toLowerCase();
    }


    // ---------------------------------------------------------
    // OCR – Tesseract
    // ---------------------------------------------------------

    let ocrWorker = null;
    let ocrReady = false;
    let ocrInitializing = false;
    let ocrInitializationPromise = null;
    let ocrConfig = null;
    let selectedOcrLanguage = 'nor';
    let selectedOcrLanguageName = 'Norsk';
    let availableOcrLanguages = {};


    // ---------------------------------------------------------
    // Generelle funksjoner
    // ---------------------------------------------------------


    // ---------------------------------------------------------
    // OCR – Initialisering
    // ---------------------------------------------------------

    console.info(
        'PDFKommentar: Global OCR-diagnostikk:',
        {
            windowTesseract: typeof window.Tesseract,
            selfTesseract: typeof self.Tesseract,
            globalThisTesseract: typeof globalThis.Tesseract,
            windowEqualsSelf: window === self,
            windowEqualsGlobalThis: window === globalThis,
            createWorker: window.Tesseract
                ? typeof window.Tesseract.createWorker
                : 'ikke tilgjengelig'
        }
    );


async function initializeOcr() {
    console.info(
        'PDFKommentar: initializeOcr() ble kalt.'
    );

    // -------------------------------------------------
    // Allerede initialisert
    // -------------------------------------------------

    if (ocrReady && ocrWorker) {
        console.info(
            'PDFKommentar: OCR er allerede initialisert. Gjenbruker worker.'
        );

        return ocrWorker;
    }

    // -------------------------------------------------
    // Initialisering pågår
    // -------------------------------------------------

    if (ocrInitializationPromise) {
        console.info(
            'PDFKommentar: OCR-initialisering pågår allerede. Gjenbruker eksisterende Promise.'
        );

        return ocrInitializationPromise;
    }

    setStatus('Klargjør lokal OCR-motor...');

    ocrInitializing = true;

    console.info(
        'PDFKommentar: Oppretter ny OCR-initialisering.'
    );

    ocrInitializationPromise = (async function() {
        try {
            // -------------------------------------------------
            // Finn Tesseract i tilgjengelige vindusrammer
            // -------------------------------------------------

            function findTesseract() {
                const contexts = [];
                const visited = [];

                function addContext(context) {
                    if (!context || visited.indexOf(context) !== -1) {
                        return;
                    }

                    visited.push(context);
                    contexts.push(context);
                }

                addContext(window);

                let index = 0;

                while (index < contexts.length && index < 50) {
                    const context = contexts[index++];

                    try {
                        if (context.parent) {
                            addContext(context.parent);
                        }
                    } catch (error) {}

                    try {
                        if (context.top) {
                            addContext(context.top);
                        }
                    } catch (error) {}

                    try {
                        for (
                            let i = 0;
                            i < context.frames.length;
                            i++
                        ) {
                            addContext(context.frames[i]);
                        }
                    } catch (error) {}
                }

                console.info(
                    'PDFKommentar: Antall undersøkte vindusrammer =',
                    contexts.length
                );

                for (let i = 0; i < contexts.length; i++) {
                    try {
                        const candidate = contexts[i].Tesseract;

                        console.info(
                            'PDFKommentar: Ramme',
                            i,
                            'Tesseract =',
                            typeof candidate,
                            'createWorker =',
                            candidate
                                ? typeof candidate.createWorker
                                : 'ikke tilgjengelig'
                        );

                        if (
                            candidate &&
                            typeof candidate.createWorker === 'function'
                        ) {
                            console.info(
                                'PDFKommentar: Tesseract funnet i ramme',
                                i
                            );

                            return candidate;
                        }
                    } catch (error) {
                        console.warn(
                            'PDFKommentar: Feil ved undersøkelse av ramme',
                            i,
                            error
                        );
                    }
                }

                return null;
            }

            const tesseract = findTesseract();

            if (
                !tesseract ||
                typeof tesseract.createWorker !== 'function'
            ) {
                throw new Error(
                    'Fant ikke Tesseract.js med createWorker.'
                );
            }

            // -------------------------------------------------
            // Hent lokal OCR-konfigurasjon
            // -------------------------------------------------

            console.info(
                'PDFKommentar: Henter OCR-konfigurasjon.'
            );

            const response =
                await window.webviewApi.postMessage({
                    type: 'getOcrConfig'
                });

            if (!response || response.error) {
                throw new Error(
                    response && response.error
                        ? response.error
                        : 'Kunne ikke hente OCR-konfigurasjonen.'
                );
            }

            ocrConfig = response;
            if (response.language) {
                selectedOcrLanguage = response.language;
            }
            if (response.languageName) {
                selectedOcrLanguageName = response.languageName;
            }
            if (response.languages) {
                availableOcrLanguages = response.languages;
                renderOcrLanguageMenu();
            }
            updateOcrLanguageButton();

            console.info(
                'PDFKommentar: OCR-konfigurasjon mottatt.'
            );

            console.info(
                'PDFKommentar: Worker-adresse =',
                ocrConfig.workerPath
            );

            console.info(
                'PDFKommentar: Core-adresse =',
                ocrConfig.corePath
            );

            console.info(
                'PDFKommentar: Language-adresse =',
                ocrConfig.langPath
            );

            // -------------------------------------------------
            // Start lokal Tesseract-worker
            // -------------------------------------------------

            const languageToLoad = selectedOcrLanguage || ocrConfig.language || 'nor';
            setStatus('Starter OCR (' + (selectedOcrLanguageName || languageToLoad) + ')...');

            console.info(
                'PDFKommentar: Starter createWorker().'
            );

            try {
                const workerPromise = tesseract.createWorker(
                    languageToLoad,
                    1,
                    {
                        workerPath: ocrConfig.workerPath,
                        corePath: ocrConfig.corePath,
                        langPath: ocrConfig.langPath,
                        gzip: false,

                        logger: function(message) {
                            console.info(
                                'PDFKommentar: Full Tesseract-melding:',
                                message
                            );

                            const status =
                                message && message.status
                                    ? message.status
                                    : 'ingen status';

                            const progress =
                                message &&
                                typeof message.progress === 'number'
                                    ? Math.round(message.progress * 100)
                                    : null;

                            if (message && message.status) {
                                setStatus(
                                    'OCR: ' + message.status +
                                    (
                                        progress !== null
                                            ? ' (' + progress + '%)'
                                            : ''
                                    )
                                );
                            }

                            console.info(
                                'PDFKommentar: Tesseract-status:',
                                status,
                                'progress:',
                                progress !== null
                                    ? progress + '%'
                                    : 'ikke oppgitt'
                            );
                        }
                    }
                );

                console.info(
                    'PDFKommentar: createWorker() returnerte:',
                    typeof workerPromise,
                    workerPromise
                        ? Object.prototype.toString.call(workerPromise)
                        : String(workerPromise)
                );

                ocrWorker = await workerPromise;

                console.info(
                    'PDFKommentar: createWorker() fullført.'
                );

            } catch (workerError) {
                console.error(
                    'PDFKommentar: WORKER-FEIL – rå verdi:',
                    workerError
                );

                console.error(
                    'PDFKommentar: WORKER-FEIL – type:',
                    typeof workerError
                );

                console.error(
                    'PDFKommentar: WORKER-FEIL – string:',
                    String(workerError)
                );

                try {
                    console.error(
                        'PDFKommentar: WORKER-FEIL – JSON:',
                        JSON.stringify(workerError)
                    );
                } catch (jsonError) {
                    console.error(
                        'PDFKommentar: Kunne ikke serialisere worker-feilen:',
                        jsonError
                    );
                }

                if (workerError && workerError.stack) {
                    console.error(
                        'PDFKommentar: WORKER-FEIL – stack:',
                        workerError.stack
                    );
                }

                throw workerError;
            }

            // -------------------------------------------------
            // OCR er klar
            // -------------------------------------------------

            ocrReady = true;

            setStatus(
                'Lokal OCR-motor er klar (' + (selectedOcrLanguageName || languageToLoad) + ').'
            );

            console.info(
                'PDFKommentar: Tesseract OCR er klar.'
            );

            return ocrWorker;

        } catch (error) {
            ocrWorker = null;
            ocrReady = false;

            console.error(
                'PDFKommentar: OCR-initialisering feilet – rå verdi:',
                error
            );

            console.error(
                'PDFKommentar: OCR-initialisering feilet – type:',
                typeof error
            );

            console.error(
                'PDFKommentar: OCR-initialisering feilet – string:',
                String(error)
            );

            setStatus(
                'OCR kunne ikke startes: ' + String(error)
            );

            throw error;

        } finally {
            ocrInitializing = false;

            console.info(
                'PDFKommentar: OCR-initialisering avsluttet. Rydder Promise.'
            );

            ocrInitializationPromise = null;
        }
    })();

    return ocrInitializationPromise;
}




    function updateOcrLanguageButton() {
        if (!ocrLanguageButton) return;
        ocrLanguageButton.textContent = 'Språk: ' + selectedOcrLanguageName + ' ▾';
        ocrLanguageButton.title = 'Valgt OCR-språk: ' + selectedOcrLanguageName;
    }

    function renderOcrLanguageMenu() {
        if (!ocrLanguageMenu) return;
        ocrLanguageMenu.replaceChildren();
        Object.keys(availableOcrLanguages).forEach(function(code) {
            const item = document.createElement('button');
            item.type = 'button';
            item.textContent = availableOcrLanguages[code];
            item.dataset.language = code;
            item.setAttribute('role', 'menuitemradio');
            item.setAttribute('aria-checked', code === selectedOcrLanguage ? 'true' : 'false');
            if (code === selectedOcrLanguage) item.classList.add('selected');
            item.addEventListener('click', function(event) {
                event.stopPropagation();
                chooseOcrLanguage(code);
            });
            ocrLanguageMenu.appendChild(item);
        });
    }

    async function chooseOcrLanguage(language) {
        const languageName = availableOcrLanguages[language];
        if (!languageName || language === selectedOcrLanguage) {
            ocrLanguageMenu.classList.add('hidden');
            return;
        }

        ocrLanguageButton.disabled = true;
        try {
            const result = await sendMessage({
                type: 'setOcrLanguage',
                language: language,
            });
            if (!result || result.error) {
                throw new Error(result && result.error ? result.error : 'Kunne ikke lagre språkvalget.');
            }

            selectedOcrLanguage = language;
            selectedOcrLanguageName = languageName;
            updateOcrLanguageButton();
            renderOcrLanguageMenu();

            // Vent på eventuell oppstart før den aktive worker-en bytter språk.
            if (ocrInitializationPromise) {
                try { await ocrInitializationPromise; } catch (initializationError) {}
            }

            // Bytt språk i eksisterende worker. OCR-modellen lastes på nytt.
            if (ocrWorker && ocrReady) {
                setStatus('Bytter OCR-språk til ' + languageName + '...');
                ocrReady = false;
                await ocrWorker.reinitialize(language);
                ocrReady = true;
            }

            if (ocrConfig) {
                ocrConfig.language = language;
                ocrConfig.languageName = languageName;
            }
            updateOcrLanguageButton();
            renderOcrLanguageMenu();
            ocrLanguageMenu.classList.add('hidden');
            setStatus('OCR-språk valgt: ' + languageName + '.');
        } catch (error) {
            ocrReady = false;
            if (ocrWorker) {
                try { await ocrWorker.terminate(); } catch (terminateError) {}
                ocrWorker = null;
            }
            setStatus('Kunne ikke bytte OCR-språk: ' + String(error));
        } finally {
            ocrLanguageButton.disabled = false;
        }
    }

    async function loadSavedOcrLanguage() {
        try {
            const result = await sendMessage({ type: 'getOcrConfig' });
            if (result && !result.error) {
                ocrConfig = result;
                selectedOcrLanguage = result.language || 'nor';
                selectedOcrLanguageName = result.languageName || 'Norsk';
                availableOcrLanguages = result.languages || {};
                renderOcrLanguageMenu();
                updateOcrLanguageButton();
            }
        } catch (error) {
            console.warn('PDFKommentar: Kunne ikke hente lagret OCR-språk:', error);
        }
    }

    function setStatus(message) {
        status.textContent = message;
    }

    function setControlsEnabled(enabled) {
        if (!enabled) {
            pdfSearchButton.disabled = true;
            pdfSearchInput.disabled = true;
        }
        prevPageButton.disabled = !enabled;
        nextPageButton.disabled = !enabled;
        zoomOutButton.disabled = !enabled;
        zoomInButton.disabled = !enabled;
        fitWidthButton.disabled = !enabled;
        addCommentButton.disabled = !enabled;
        getPdfTextButton.disabled = !enabled;
        pasteFormulaButton.disabled = !enabled;
        if (diagramButton) diagramButton.disabled = !enabled;

        if (!enabled) {
            prevCommentButton.disabled = true;
            nextCommentButton.disabled = true;
        }

        updateCommentNavigation();
    }

    function updatePageInfo() {
        if (!pdfDocument) {
            pageNumberInput.value = '0';
            pageTotal.textContent = '0';

            prevPageButton.disabled = true;
            nextPageButton.disabled = true;

            return;
        }

        pageNumberInput.value = String(currentPage);
        pageNumberInput.max = String(pdfDocument.numPages);
        pageTotal.textContent = String(pdfDocument.numPages);

        prevPageButton.disabled = currentPage <= 1;
        nextPageButton.disabled =
            currentPage >= pdfDocument.numPages;
    }

    function updateZoomInfo() {
        zoomInfo.textContent =
            Math.round(scale * 100) + ' %';
    }

    async function sendMessage(message) {
        if (
            !window.webviewApi ||
            typeof window.webviewApi.postMessage !== 'function'
        ) {
            throw new Error(
                'Joplin webviewApi er ikke tilgjengelig.'
            );
        }

        return await window.webviewApi.postMessage(message);
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function getSelectedAnnotation() {
        if (!selectedAnnotationId) {
            return null;
        }

        return annotations.find(function(annotation) {
            return annotation.id === selectedAnnotationId;
        }) || null;
    }

    function getAnnotationForDelete() {
        const targetId = hoveredAnnotationId || selectedAnnotationId;
        if (!targetId) return null;
        return annotations.find(function(annotation) {
            return annotation.id === targetId;
        }) || null;
    }

    function updateDeleteCommentButton() {
        const annotation = getAnnotationForDelete();
        const link = selectedAreaLinkId && areaLinks.find(function(item) { return item.id === selectedAreaLinkId; });
        const diagramSelected = !!(selectedDiagramId && selectedDiagramDocumentId && selectedDiagramNoteId);
        deleteCommentButton.disabled = !link && !annotation && !diagramSelected;
        deleteCommentButton.title = link
            ? 'Slett det valgte lenkeparet'
            : annotation ? 'Slett kommentaren under musepekeren eller den valgte kommentaren'
            : diagramSelected ? 'Slett det valgte diagrammet i Markdown'
            : 'Pek på eller velg en kommentar for å slette den';
    }

    function getPageView(pageNumber) {
        return pageViews.find(function(view) {
            return view.pageNumber === pageNumber;
        }) || null;
    }

    // ---------------------------------------------------------
    // Avbryt aktive PDF-gjengivelser
    // ---------------------------------------------------------

    function cancelActiveRendering() {
        pageViews.forEach(function(view) {
            if (!view.renderTask) {
                return;
            }

            try {
                view.renderTask.cancel();
            } catch (error) {
                // Gjengivelsen kan allerede være avsluttet.
            }

            view.renderTask = null;
        });
    }

    // ---------------------------------------------------------
    // Sortering av kommentarer
    // ---------------------------------------------------------

    function getSortedAnnotations() {
        return annotations.slice().sort(function(a, b) {
            if (a.page !== b.page) {
                return a.page - b.page;
            }

            if (Math.abs(a.y - b.y) > 0.000001) {
                return a.y - b.y;
            }

            if (Math.abs(a.x - b.x) > 0.000001) {
                return a.x - b.x;
            }

            return 0;
        });
    }

    function updateCommentNavigation() {
        const sorted = getSortedAnnotations();
        const count = sorted.length;

        const selectedIndex = sorted.findIndex(function(annotation) {
            return annotation.id === selectedAnnotationId;
        });

        commentNumberInput.value =
            selectedIndex >= 0
                ? String(selectedIndex + 1)
                : '0';

        commentTotal.textContent = String(count);

        const hasComments = count > 0;

        prevCommentButton.disabled =
            !hasComments || selectedIndex === 0;

        nextCommentButton.disabled =
            !hasComments || selectedIndex === count - 1;

        if (hasComments && selectedIndex === -1) {
            prevCommentButton.disabled = false;
            nextCommentButton.disabled = false;
        }

        updateDeleteCommentButton();
    }

    // ---------------------------------------------------------
    // Rulling til et element i PDF-beholderen
    // ---------------------------------------------------------

    function scrollElementIntoViewer(element, align) {
        if (!element) {
            return;
        }

        const containerRect =
            viewerContainer.getBoundingClientRect();

        const elementRect =
            element.getBoundingClientRect();

        let targetTop =
            viewerContainer.scrollTop +
            elementRect.top -
            containerRect.top;

        if (align === 'center') {
            targetTop -= (
                viewerContainer.clientHeight -
                elementRect.height
            ) / 2;
        } else if (align === 'bottom') {
            targetTop -= (
                viewerContainer.clientHeight -
                elementRect.height
            );
        } else {
            targetTop -= 12;
        }

        const maxScroll = Math.max(
            0,
            viewerContainer.scrollHeight -
            viewerContainer.clientHeight
        );

        targetTop = clamp(targetTop, 0, maxScroll);

        viewerContainer.scrollTo({
            top: targetTop,
            behavior: 'smooth',
        });
    }

    function scrollToPage(pageNumber) {
        const view = getPageView(pageNumber);

        if (!view) {
            return;
        }

        currentPage = pageNumber;
        updatePageInfo();

        scrollElementIntoViewer(view.wrapper, 'top');
    }

    function scrollToAnnotation(annotation) {
        const view = getPageView(annotation.page);

        if (!view) {
            return;
        }

        currentPage = annotation.page;
        updatePageInfo();

        const box = view.layer.querySelector(
            '[data-annotation-id="' + annotation.id + '"]'
        );

        if (box) {
            scrollElementIntoViewer(box, 'center');
        } else {
            scrollToPage(annotation.page);
        }
    }

    // ---------------------------------------------------------
    // Kommentar-navigering
    // ---------------------------------------------------------

    async function navigateComment(direction) {
        if (!pdfDocument) {
            return;
        }

        const sorted = getSortedAnnotations();

        if (sorted.length === 0) {
            updateCommentNavigation();
            return;
        }

        const selectedIndex = sorted.findIndex(function(annotation) {
            return annotation.id === selectedAnnotationId;
        });

        let nextIndex;

        if (selectedIndex === -1) {
            nextIndex = direction > 0
                ? 0
                : sorted.length - 1;
        } else {
            nextIndex = selectedIndex + direction;
        }

        if (nextIndex < 0 || nextIndex >= sorted.length) {
            return;
        }

        const annotation = sorted[nextIndex];
        const existingView = getPageView(annotation.page);

        try {
            if (!existingView || !existingView.rendered) {
                setStatus('Gjør klar side ' + annotation.page + ' ...');
                await renderAllPages(annotation.page, 12);
            }

            const view = getPageView(annotation.page);
            if (!view || !view.rendered) {
                setStatus('Kunne ikke vise siden til kommentaren.');
                return;
            }

            closeCommentEditor();
            selectedAnnotationId = annotation.id;
            selectAnnotation(annotation, false);
            scrollToAnnotation(annotation);

        } catch (error) {
            setStatus('Feil ved navigering til kommentar: ' + String(error));
        }
    }

    // ---------------------------------------------------------
    // Oppdater sidetall ved manuell rulling
    // ---------------------------------------------------------

    function updateCurrentPageFromScroll() {
        if (
            !pdfDocument ||
            pageViews.length === 0 ||
            pageNavigationInProgress
        ) {
            return;
        }

        const containerRect =
            viewerContainer.getBoundingClientRect();

        const referenceY = containerRect.top + 24;

        let bestView = null;
        let bestDistance = Infinity;

        pageViews.forEach(function(view) {
            const rect = view.wrapper.getBoundingClientRect();

            if (
                rect.top <= referenceY &&
                rect.bottom >= referenceY
            ) {
                bestView = view;
                bestDistance = 0;
                return;
            }

            const distance = rect.top > referenceY
                ? rect.top - referenceY
                : referenceY - rect.bottom;

            if (distance < bestDistance) {
                bestDistance = distance;
                bestView = view;
            }
        });

        if (bestView && bestView.pageNumber !== currentPage) {
            currentPage = bestView.pageNumber;
            updatePageInfo();
        }
    }

    function scheduleScrollUpdate() {
        if (scrollUpdatePending) {
            return;
        }

        scrollUpdatePending = true;

        requestAnimationFrame(function() {
            scrollUpdatePending = false;
            updateCurrentPageFromScroll();
            renderPagesNearCurrentPage();
            schedulePdfPositionSave();
        });
    }

    viewerContainer.addEventListener(
        'scroll',
        scheduleScrollUpdate,
        { passive: true }
    );

    // ---------------------------------------------------------
    // Navigasjonshistorikk per PDF (maks. 10 posisjoner)
    // Posisjonene lagres som side + relative scrollkoordinater.
    // ---------------------------------------------------------

    function getPdfPosition() {
        const maxTop = Math.max(1, viewerContainer.scrollHeight - viewerContainer.clientHeight);
        const maxLeft = Math.max(1, viewerContainer.scrollWidth - viewerContainer.clientWidth);
        return {
            page: Math.max(1, currentPage || 1),
            y: Number((viewerContainer.scrollTop / maxTop).toFixed(4)),
            x: Number((viewerContainer.scrollLeft / maxLeft).toFixed(4))
        };
    }

    function samePdfPosition(a, b) {
        return !!a && !!b && a.page === b.page && Math.abs(a.y-b.y) < 0.003 && Math.abs(a.x-b.x) < 0.003;
    }

    function updatePdfNavigationButtons() {
        backPdfLinkButton.disabled = pdfNavigationHistoryIndex <= 0;
        forwardPdfLinkButton.disabled = pdfNavigationHistoryIndex < 0 || pdfNavigationHistoryIndex >= pdfNavigationHistory.length - 1;
    }

    function schedulePdfPositionSave() {
        if (!pdfDocument || !navigationHistoryDocumentId || suppressNavigationHistory || suppressInitialPdfPositionSave) return;
        if (navigationSaveTimer) clearTimeout(navigationSaveTimer);
        navigationSaveTimer = setTimeout(function() {
            navigationSaveTimer = null;
            recordPdfPosition(false);
        }, 2000);
    }

    async function recordPdfPosition(force) {
        if (!pdfDocument || !navigationHistoryDocumentId) return;
        const position = getPdfPosition();
        if (!force && samePdfPosition(pdfNavigationHistory[pdfNavigationHistoryIndex], position)) return;
        pdfNavigationHistory = pdfNavigationHistory.slice(0, pdfNavigationHistoryIndex + 1);
        pdfNavigationHistory.push(position);
        if (pdfNavigationHistory.length > 10) pdfNavigationHistory.shift();
        pdfNavigationHistoryIndex = pdfNavigationHistory.length - 1;
        updatePdfNavigationButtons();
        try {
            await sendMessage({ type:'savePdfNavigationHistory', history:pdfNavigationHistory, historyIndex:pdfNavigationHistoryIndex });
        } catch (error) {
            console.warn('PDFKommentar: Kunne ikke lagre PDF-posisjon:', error);
        }
    }

    async function restorePdfPosition(position, saveAfter) {
        if (!position || !pdfDocument) return;
        suppressNavigationHistory = true;
        const page = Math.max(1, Math.min(pdfDocument.numPages, Number(position.page) || 1));
        const view = getPageView(page);
        if (view && !view.rendered) await renderPageView(view, pdfDocument, scale, renderingGeneration);
        const maxTop = Math.max(0, viewerContainer.scrollHeight - viewerContainer.clientHeight);
        const maxLeft = Math.max(0, viewerContainer.scrollWidth - viewerContainer.clientWidth);
        currentPage = page;
        updatePageInfo();
        viewerContainer.scrollTo({ top:Math.max(0, Math.min(maxTop, (Number(position.y)||0)*maxTop)), left:Math.max(0, Math.min(maxLeft, (Number(position.x)||0)*maxLeft)), behavior:'smooth' });
        setTimeout(function() { suppressNavigationHistory = false; if (saveAfter) schedulePdfPositionSave(); }, 700);
    }

    function navigatePdfHistory(direction) {
        const next = pdfNavigationHistoryIndex + direction;
        if (next < 0 || next >= pdfNavigationHistory.length) return;
        if (navigationSaveTimer) { clearTimeout(navigationSaveTimer); navigationSaveTimer = null; }
        pdfNavigationHistoryIndex = next;
        updatePdfNavigationButtons();
        restorePdfPosition(pdfNavigationHistory[next], false);
        sendMessage({ type:'savePdfNavigationHistory', history:pdfNavigationHistory, historyIndex:pdfNavigationHistoryIndex }).catch(function(error) {
            console.warn('PDFKommentar: Kunne ikke oppdatere navigasjonshistorikk:', error);
        });
    }

    // ---------------------------------------------------------
    // Kommentarredigering
    // ---------------------------------------------------------

    function closeCommentEditor() {
        commentEditor.classList.add('hidden');
        commentText.value = '';
        commentText.placeholder = 'Skriv kommentar til markert område...';
        saveCommentButton.textContent = 'Lagre kommentar';
        commentEditor.classList.add('hidden');
        pendingAnnotation = null;
        originalAnnotation = null;

    }

    function clearSelection() {
        if (selectionElement) {
            selectionElement.remove();
            selectionElement = null;
        }

        drawingStart = null;
    }

    function clearSelectedAnnotation(clearEditor) {
        selectedAnnotationId = null;
        hoveredAnnotationId = null;

        if (clearEditor) {
            closeCommentEditor();
        }

        renderAnnotations();
        updateCommentNavigation();
    }

    function openCommentEditor(annotation, isNew, focusInput) {
        selectedAnnotationId = isNew ? null : annotation.id;

        pendingAnnotation = isNew
            ? annotation
            : null;

        originalAnnotation = isNew
            ? null
            : Object.assign({}, annotation);

        commentEditor.classList.remove('hidden');
        commentText.value = annotation.text || '';

        const isExtractedText = annotation.type === 'extracted-text';
        commentText.placeholder = isExtractedText
            ? 'Rediger hentet PDF-tekst...'
            : 'Skriv kommentar til markert område...';
        saveCommentButton.textContent = isNew
            ? 'Lagre kommentar'
            : 'Lagre endringer';

        if (focusInput !== false) {
            commentText.focus();
        }

        renderAnnotations();
        updateCommentNavigation();
    }

    // ---------------------------------------------------------
    // Markeringsmodus
    // ---------------------------------------------------------

    function setDrawingMode(enabled) {
        if (enabled && diagramDrawingMode) setDiagramDrawingMode(false);
        if (enabled && linkMode) setLinkMode(false);
        if (enabled && crossLinkMode) setCrossLinkMode(false);
        if (enabled && textSelectionMode) setTextSelectionMode(false);
        if (enabled && mathMode) setMathMode(false);

        drawingMode = enabled;

        pageViews.forEach(function(view) {
            view.wrapper.classList.toggle('drawing', drawingMode);
        });

        addCommentButton.classList.toggle('active', drawingMode);
        addCommentButton.textContent = drawingMode
            ? 'Avslutt markering'
            : 'Marker område';

        if (drawingMode) {
            clearSelectedAnnotation(true);
            setStatus('Dra med musen over området du vil kommentere.');
        } else if (pdfDocument) {
            setStatus('Markering deaktivert.');
        }
    }

    function setTextSelectionMode(enabled) {
        if (enabled && diagramDrawingMode) setDiagramDrawingMode(false);
        if (enabled && linkMode) setLinkMode(false);
        if (enabled && crossLinkMode) setCrossLinkMode(false);
        if (enabled && drawingMode) setDrawingMode(false);
        if (enabled && mathMode) setMathMode(false);

        textSelectionMode = enabled;

        pageViews.forEach(function(view) {
            view.wrapper.classList.toggle('textDrawing', textSelectionMode);
        });

        getPdfTextButton.classList.toggle('active', textSelectionMode);
        getPdfTextButton.textContent = textSelectionMode
            ? 'Avslutt tekstmarkering'
            : 'Hent PDF-tekst';

        if (textSelectionMode) {
            clearSelectedAnnotation(true);
            setStatus('Dra over teksten du vil hente fra PDF-en.');
        } else if (pdfDocument) {
            setStatus('Tekstmarkering deaktivert.');
        }
    }

    function setMathMode(enabled) {
        if (enabled && diagramDrawingMode) setDiagramDrawingMode(false);
        if (enabled && linkMode) setLinkMode(false);
        if (enabled && crossLinkMode) setCrossLinkMode(false);
        if (enabled && drawingMode) setDrawingMode(false);
        if (enabled && textSelectionMode) setTextSelectionMode(false);

        mathMode = enabled;

        pageViews.forEach(function(view) {
            view.wrapper.classList.toggle('mathDrawing', mathMode);
        });

        pasteFormulaButton.classList.toggle('active', mathMode);
        pasteFormulaButton.textContent = mathMode
            ? 'Avslutt Lim formel'
            : 'Lim formel';

        if (mathMode) {
            clearSelectedAnnotation(true);
            setStatus('Dra over området der LaTeX-formelen skal plasseres i notatet.');
        } else if (pdfDocument) {
            setStatus('Formelinnliming deaktivert.');
        }
    }

    // ---------------------------------------------------------
    // Koordinater
    // ---------------------------------------------------------

    function getCanvasPosition(event, targetCanvas) {
        const rect = targetCanvas.getBoundingClientRect();

        const x = Math.max(
            0,
            Math.min(rect.width, event.clientX - rect.left)
        );

        const y = Math.max(
            0,
            Math.min(rect.height, event.clientY - rect.top)
        );

        return {
            x: x,
            y: y,
            width: rect.width,
            height: rect.height,
        };
    }

    // ---------------------------------------------------------
    // Avbryt PDF-lasting og frigjør gjeldende dokument
    // ---------------------------------------------------------

    function cancelPdfOpenAndClearDocument() {
        pdfOpenGeneration++;
        renderingGeneration++;
        loading = false;
        cancelActiveRendering();

        if (activePdfJsLoadingTask) {
            try {
                activePdfJsLoadingTask.destroy();
            } catch (error) {
                // Lastingen kan allerede være avsluttet.
            }
            activePdfJsLoadingTask = null;
        }

        const oldDocument = pdfDocument;
        pdfDocument = null;

        if (oldDocument && typeof oldDocument.destroy === 'function') {
            try {
                oldDocument.destroy();
            } catch (error) {
                // Dokumentet kan allerede være lukket.
            }
        }
    }


    // ---------------------------------------------------------
    // PDF-liste
    // ---------------------------------------------------------


async function refreshPdfList(options) {
    const settings = options || {};
    const requestedNoteId = settings.noteId || null;
    const refreshGeneration = ++pdfListRefreshGeneration;

    const refreshPromise = (async function() {
        try {
            const previousNoteId = currentNoteId;
            const previousPdfPath = loadedPdfPath;

            // Behold gjeldende liste/visning mens forespørselen pågår.
            // En eldre eller treg forespørsel skal ikke tømme dropdown-menyen.
            const response = settings.response || await sendMessage({
                type: 'getPdfList',
                noteId: requestedNoteId,
            });

            if (refreshGeneration !== pdfListRefreshGeneration) return;
            if (response && response.type === 'pdfListStale') return;
            if (!response || response.error) {
                throw new Error(response && response.error ? response.error : 'Kunne ikke hente PDF-listen.');
            }
            if (requestedNoteId && response.noteId !== requestedNoteId) return;

            const files = response.files || [];
            if (response.crossLinkPending) {
                setCrossLinkMode(true, 1);
            } else if (crossLinkMode && crossLinkPhase === 1 && !response.crossLinkPending) {
                setCrossLinkMode(false);
            }
            const sameNote = previousNoteId === response.noteId;
            const retainedFile = sameNote && previousPdfPath
                ? files.find(function(file) {
                    return file.exists && normalizePdfPath(file.path) === normalizePdfPath(previousPdfPath);
                })
                : null;
            const keepCurrentPdf = !!pdfDocument && !!retainedFile;

            if (refreshGeneration !== pdfListRefreshGeneration) return;
            currentNoteId = response.noteId || null;
            pdfSelect.innerHTML = '';

            if (files.length === 0) {
                pdfSelect.innerHTML = '<option value="">Ingen PDF-filer funnet</option>';
                cancelPdfOpenAndClearDocument();
                closeCommentEditor();
                clearSelection();
                setDrawingMode(false);
                setTextSelectionMode(false);
                setMathMode(false);
                selectedAnnotationId = null;
                pointerInteraction = null;
                pdfDocument = null;
                loadedPdfIndex = null;
                loadedPdfPath = null;
                annotations = [];
                areaLinks = [];
                crossLinks = [];
                setLinkMode(false);
                pageViews = [];
                currentPage = 1;
                pagesContainer.innerHTML = '';
                setControlsEnabled(false);
                updatePageInfo();
                updateCommentNavigation();
                setStatus('Ingen PDF-filer funnet i notatet: ' + (response.noteTitle || 'Uten tittel'));
                return;
            }

            const placeholderOption = document.createElement('option');
            placeholderOption.value = '';
            placeholderOption.textContent = 'Velg PDF fra notatet';
            placeholderOption.selected = true;
            pdfSelect.appendChild(placeholderOption);

            let availableCount = 0;
            files.forEach(function(file) {
                const option = document.createElement('option');
                option.value = String(file.index);
                option.dataset.path = file.path || '';
                option.dataset.noteId = response.noteId || '';
                if (file.exists) {
                    option.textContent = file.name + ' (' + file.sizeMB + ' MB)';
                    availableCount++;
                } else {
                    option.textContent = file.name + ' (mangler)';
                    option.disabled = true;
                }
                pdfSelect.appendChild(option);
            });

            if (keepCurrentPdf) {
                pdfSelect.value = String(retainedFile.index);
                loadedPdfIndex = Number(retainedFile.index);
                loadedPdfPath = retainedFile.path;
                setStatus('Notat: ' + response.noteTitle + ' | PDF-listen er oppdatert.');
                return;
            }

            // Ved åpning av et nytt notat velges første PDF-lenke automatisk.
            // Listen beholder rekkefølgen fra lenkene i Markdown-notatet.
            // Navigering direkte til en kommentar kan deaktivere dette og velge målfilen selv.
            const firstAvailableOption = Array.from(pdfSelect.options).find(function(option) {
                return !!option.dataset.path && !option.disabled;
            });
            if (settings.autoOpenFirst !== false && firstAvailableOption) {
                pdfSelect.value = firstAvailableOption.value;
                await openSelectedPdf();
                return;
            }

            cancelPdfOpenAndClearDocument();
            closeCommentEditor();
            clearSelection();
            setDrawingMode(false);
            setTextSelectionMode(false);
            setMathMode(false);
            selectedAnnotationId = null;
            pointerInteraction = null;
            pdfDocument = null;
            loadedPdfIndex = null;
            loadedPdfPath = null;
            annotations = [];
            areaLinks = [];
            crossLinks = [];
            pageViews = [];
            currentPage = 1;
            pagesContainer.innerHTML = '';
            setControlsEnabled(false);
            updatePageInfo();
            updateCommentNavigation();
            setStatus('Notat: ' + response.noteTitle + ' | Tilgjengelige PDF-filer: ' + availableCount);
        } catch (error) {
            if (refreshGeneration !== pdfListRefreshGeneration) return;
            pdfSelect.innerHTML = '<option value="">Feil ved henting av PDF-listen – prøv igjen</option>';
            cancelPdfOpenAndClearDocument();
            closeCommentEditor();
            clearSelection();
            pdfDocument = null;
            loadedPdfIndex = null;
            loadedPdfPath = null;
            annotations = [];
            pageViews = [];
            currentPage = 1;
            currentNoteId = null;
            pagesContainer.innerHTML = '';
            setControlsEnabled(false);
            updatePageInfo();
            updateCommentNavigation();
            setStatus('Feil ved oppdatering av PDF-listen: ' + String(error));
            console.error('PDFKommentar: Feil ved oppdatering av PDF-listen:', error);
        } finally {
            if (refreshGeneration === pdfListRefreshGeneration && pdfListRefreshPromise === refreshPromise) {
                pdfListRefreshPromise = null;
            }
        }
    })();

    pdfListRefreshPromise = refreshPromise;
    return refreshPromise;
}


    // ---------------------------------------------------------
    // Oppdater listen før et eksplisitt PDF-valg åpnes
    // ---------------------------------------------------------

    async function handlePdfSelectionChange() {
        const selectedOption = pdfSelect.options[pdfSelect.selectedIndex];
        const selectedPath = selectedOption
            ? selectedOption.dataset.path || ''
            : '';

        if (!selectedPath) {
            return;
        }

        try {
            // Dropdownen bygges ved notatendring og etter sletting. Ikke kjør en
            // ny full getPdfList/resourcePath/stat-runde ved hvert PDF-valg.
            const selectedNoteId = selectedOption && selectedOption.dataset.noteId || '';
            if (selectedNoteId && currentNoteId && selectedNoteId !== currentNoteId) {
                await refreshPdfList({ noteId: selectedNoteId });
            }

            const matchingOption = Array.from(pdfSelect.options).find(function(option) {
                return normalizePdfPath(option.dataset.path) === normalizePdfPath(selectedPath);
            });

            if (!matchingOption || matchingOption.disabled) {
                setStatus('Den valgte PDF-filen er ikke lenger tilgjengelig i notatet.');
                return;
            }

            pdfSelect.value = matchingOption.value;
            await openSelectedPdf();

        } catch (error) {
            setStatus('Kunne ikke oppdatere eller åpne valgt PDF: ' + String(error));
            console.error('PDFKommentar: Feil ved valg av PDF:', error);
        }
    }


    // ---------------------------------------------------------
    // Last ned PDF i blokker
    // ---------------------------------------------------------

    async function downloadPdfChunks(info, requestId, generation) {
        const chunks = [];

        setStatus(
            'Henter PDF: ' + info.name +
            ' (' + (info.size / 1024 / 1024).toFixed(2) + ' MB)'
        );

        for (let i = 0; i < info.totalChunks; i++) {
            if (generation !== pdfOpenGeneration) {
                throw new Error('PDF_OPEN_CANCELLED');
            }

            const response = await sendMessage({
                type: 'getPdfChunk',
                index: i,
                requestId: requestId,
            });

            if (!response || response.error) {
                throw new Error(
                    response && response.error
                        ? response.error
                        : 'Feil ved overføring av PDF-blokk ' + i
                );
            }

            if (
                response.type !== 'pdfChunk' ||
                response.requestId !== requestId
            ) {
                throw new Error(
                    'Ugyldig eller foreldet svar ved overføring av PDF.'
                );
            }

            const binary = atob(response.data);
            const bytes = new Uint8Array(binary.length);

            for (let j = 0; j < binary.length; j++) {
                bytes[j] = binary.charCodeAt(j);
            }

            if (generation !== pdfOpenGeneration) {
                throw new Error('PDF_OPEN_CANCELLED');
            }

            chunks.push(bytes);

            const percent = Math.round(
                ((i + 1) / info.totalChunks) * 100
            );

            setStatus('Henter PDF: ' + percent + ' %');
        }

        const result = new Uint8Array(info.size);
        let offset = 0;

        for (const chunk of chunks) {
            result.set(chunk, offset);
            offset += chunk.length;
        }

        return result;
    }

    // ---------------------------------------------------------
    // Åpne PDF
    // ---------------------------------------------------------

    async function openSelectedPdf() {
        const generation = ++pdfOpenGeneration;
        const requestId = 'pdf-' + generation + '-' + Date.now();

        if (initialPdfPositionSaveTimer) {
            clearTimeout(initialPdfPositionSaveTimer);
            initialPdfPositionSaveTimer = null;
        }
        suppressInitialPdfPositionSave = true;
        loading = true;
        renderingGeneration++;

        // Avbryt tidligere PDF.js-lasting og rendering.
        cancelActiveRendering();

        if (activePdfJsLoadingTask) {
            try {
                activePdfJsLoadingTask.destroy();
            } catch (error) {
                // Lastingen kan allerede være avsluttet.
            }
            activePdfJsLoadingTask = null;
        }

        const previousDocument = pdfDocument;
        pdfDocument = null;

        if (previousDocument && typeof previousDocument.destroy === 'function') {
            try {
                previousDocument.destroy();
            } catch (error) {
                // Dokumentet kan allerede være lukket.
            }
        }

        setControlsEnabled(false);
        clearPdfSearchState();

        setDrawingMode(false);
        setTextSelectionMode(false);
        setMathMode(false);
        closeCommentEditor();
        clearSelection();

        selectedAnnotationId = null;
        pointerInteraction = null;
        loadedPdfIndex = null;
        loadedPdfPath = null;
        annotations = [];
        pageViews = [];
        pagesContainer.innerHTML = '';
        viewerContainer.scrollTop = 0;
        viewerContainer.scrollLeft = 0;

        try {
            if (pdfSelect.value === '') {
                suppressInitialPdfPositionSave = false;
                return;
            }

            const selectedIndex = Number(pdfSelect.value);
            const selectedOption = pdfSelect.options[pdfSelect.selectedIndex];

            if (
                !Number.isInteger(selectedIndex) ||
                !selectedOption ||
                selectedOption.disabled
            ) {
                return;
            }

            const selectedPath = selectedOption.dataset.path || '';

            if (!selectedPath) {
                throw new Error('PDF-valget mangler filbane.');
            }

            const selectedNoteId = selectedOption.dataset.noteId || currentNoteId || '';
            const response = await sendMessage({
                type: 'openPdf',
                index: selectedIndex,
                noteId: selectedNoteId,
                path: selectedPath,
                requestId: requestId,
            });

            if (generation !== pdfOpenGeneration) {
                return;
            }

            if (!response || response.error) {
                throw new Error(
                    response && response.error
                        ? response.error
                        : 'Kunne ikke åpne PDF-filen.'
                );
            }

            if (response.type !== 'pdfReady') {
                throw new Error('Ugyldig svar ved åpning av PDF.');
            }

            const pdfBytes = await downloadPdfChunks(
                response,
                requestId,
                generation
            );

            if (generation !== pdfOpenGeneration) {
                return;
            }

            setStatus('Åpner PDF med PDF.js ...');

            if (!window.pdfjsLib) {
                throw new Error('PDF.js ble ikke lastet inn.');
            }

            const loadingTask = window.pdfjsLib.getDocument({
                data: pdfBytes,
            });

            activePdfJsLoadingTask = loadingTask;
            const loadedDocument = await loadingTask.promise;

            if (generation !== pdfOpenGeneration) {
                try { loadedDocument.destroy(); } catch (error) {}
                return;
            }

            pdfDocument = loadedDocument;
            activePdfJsLoadingTask = null;
            loadedPdfIndex = selectedIndex;
            loadedPdfPath = selectedPath;

            areaLinks = Array.isArray(response.areaLinks) ? response.areaLinks.slice() : [];
            crossLinks = Array.isArray(response.crossLinks) ? response.crossLinks.slice() : [];
            diagramAreas = Array.isArray(response.diagramAreas) ? response.diagramAreas.slice() : [];
            pdfNavigationHistory = Array.isArray(response.navigationHistory) ? response.navigationHistory.slice(-10) : [];
            pdfNavigationHistoryIndex = Number.isInteger(response.navigationHistoryIndex) ? response.navigationHistoryIndex : pdfNavigationHistory.length - 1;
            pdfNavigationHistoryIndex = Math.max(-1, Math.min(pdfNavigationHistory.length - 1, pdfNavigationHistoryIndex));
            navigationHistoryDocumentId = response.documentId || null;
            activePdfNoteId = response.noteId || null;
            updatePdfNavigationButtons();
            annotations = Array.isArray(response.annotations)
                ? response.annotations.map(function(annotation) {
                    const normalized = Object.assign({}, annotation);

                    normalized.type =
                        normalized.type === 'math-formula'
                            ? 'math-formula'
                            : normalized.type === 'extracted-text'
                                ? 'extracted-text'
                                : 'comment';

                    if (normalized.type === 'extracted-text') {
                        normalized.method =
                            normalized.method === 'ocr'
                                ? 'ocr'
                                : 'pdf';
                    } else {
                        delete normalized.method;
                    }

                    return normalized;
                })
                : [];

            currentPage = 1;
            scale = 1.0;

            updateZoomInfo();
            updateCommentNavigation();
            updatePageInfo();

            loading = false;
            setControlsEnabled(true);

            setStatus(
                'Åpnet: ' + response.name +
                ' | ' + pdfDocument.numPages + ' sider' +
                ' | Kommentarer: ' + annotations.length
            );

            // Bygg søkeindeks fra PDF-ens innebygde tekst. Skannede PDF-er
            // uten tekstlag får deaktivert søkeknapp; OCR startes ikke.
            buildPdfSearchIndex(pdfDocument);

            // Klargjør første side og plassholdere. Øvrige sider rendres ved behov.
            // Oppstartens layout-/scrollhendelser skal ikke lagres som navigasjonshistorikk:
            // en slik lagring endrer Markdown-notatet og får hele forhåndsvisningen til å blinke.
            suppressInitialPdfPositionSave = true;
            await renderAllPages(1, 12);
            await fitToWidth();
            if (pdfNavigationHistoryIndex >= 0 && pdfNavigationHistory[pdfNavigationHistoryIndex]) {
                await restorePdfPosition(pdfNavigationHistory[pdfNavigationHistoryIndex], false);
            }
            initialPdfPositionSaveTimer = setTimeout(function() {
                suppressInitialPdfPositionSave = false;
                initialPdfPositionSaveTimer = null;
            }, 1200);

        } catch (error) {
            if (generation !== pdfOpenGeneration) {
                return;
            }
            suppressInitialPdfPositionSave = false;
            if (initialPdfPositionSaveTimer) {
                clearTimeout(initialPdfPositionSaveTimer);
                initialPdfPositionSaveTimer = null;
            }

            if (String(error).indexOf('PDF_OPEN_CANCELLED') >= 0) {
                return;
            }

            pdfDocument = null;
            loadedPdfIndex = null;
            loadedPdfPath = null;
            annotations = [];
            pageViews = [];
            pagesContainer.innerHTML = '';

            setControlsEnabled(false);
            updatePageInfo();
            updateCommentNavigation();

            setStatus('Kunne ikke vise PDF: ' + String(error));
            console.error('PDFKommentar:', error);

        } finally {
            if (generation === pdfOpenGeneration) {
                loading = false;
            }
        }
    }



    async function renderPageView(
        view,
        documentForRender,
        renderScale,
        generation
    ) {
        if (!view || view.rendered) {
            return;
        }

        if (view.renderPromise) {
            return view.renderPromise;
        }

        const renderPromise = (async function() {
            try {
                if (
                    generation !== renderingGeneration ||
                    documentForRender !== pdfDocument
                ) {
                    return;
                }

                const page = view.page ||
                    await documentForRender.getPage(view.pageNumber);

                if (
                    generation !== renderingGeneration ||
                    documentForRender !== pdfDocument
                ) {
                    return;
                }

                const viewport = view.viewport ||
                    page.getViewport({
                        scale: renderScale,
                    });

                view.page = page;
                view.viewport = viewport;

                const outputScale = window.devicePixelRatio || 1;

                const pageWidth = Math.floor(viewport.width);
                const pageHeight = Math.floor(viewport.height);

                view.wrapper.style.width = pageWidth + 'px';
                view.wrapper.style.height = pageHeight + 'px';

                view.canvas.width = Math.floor(
                    viewport.width * outputScale
                );

                view.canvas.height = Math.floor(
                    viewport.height * outputScale
                );

                view.canvas.style.width =
                    Math.floor(viewport.width) + 'px';

                view.canvas.style.height =
                    Math.floor(viewport.height) + 'px';

                const renderContext = {
                    canvasContext: view.context,
                    viewport: viewport,
                    transform: outputScale !== 1
                        ? [
                            outputScale, 0,
                            0, outputScale,
                            0, 0,
                        ]
                        : null,
                };

                const task = page.render(renderContext);
                view.renderTask = task;

                await task.promise;

                view.renderTask = null;

                if (
                    generation !== renderingGeneration ||
                    documentForRender !== pdfDocument
                ) {
                    return;
                }

                view.rendered = true;

                renderAnnotationsForPage(view);

                setStatus(
                    'Viser PDF-sider: ' +
                    view.pageNumber + ' / ' +
                    documentForRender.numPages
                );

            } catch (error) {
                view.renderTask = null;

                if (
                    error &&
                    error.name === 'RenderingCancelledException'
                ) {
                    return;
                }

                throw error;

            } finally {
                view.renderPromise = null;
            }
        })();

        view.renderPromise = renderPromise;

        return renderPromise;
    }



    // ---------------------------------------------------------
    // Opprett sidevisning
    // ---------------------------------------------------------

    function createPageView(pageNumber) {
        const wrapper = document.createElement('div');
        wrapper.className = 'pageWrapper';
        wrapper.dataset.page = String(pageNumber);

        const canvas = document.createElement('canvas');
        canvas.className = 'pdfCanvas';

        const layer = document.createElement('div');
        layer.className = 'annotationLayer';

        wrapper.appendChild(canvas);
        wrapper.appendChild(layer);

        pagesContainer.appendChild(wrapper);

        const view = {
            pageNumber: pageNumber,
            wrapper: wrapper,
            canvas: canvas,
            context: canvas.getContext('2d'),
            layer: layer,
            renderTask: null,
            renderPromise: null,
            rendered: false,
            page: null,
            viewport: null,
        };

        attachPageEvents(view);

        if (drawingMode) {
            wrapper.classList.add('drawing');
        }

        return view;
    }

    // ---------------------------------------------------------
    // Tegn alle PDF-sider
    // ---------------------------------------------------------



    function renderPagesNearCurrentPage() {
        if (!pdfDocument || !pageViews.length) {
            return;
        }

        const documentForRender = pdfDocument;
        const generation = renderingGeneration;
        const firstPage = Math.max(1, currentPage - 1);
        const lastPage = Math.min(
            documentForRender.numPages,
            currentPage + 2
        );

        for (let pageNumber = firstPage; pageNumber <= lastPage; pageNumber++) {
            const view = getPageView(pageNumber);

            if (!view || view.rendered || view.renderPromise) {
                continue;
            }

            renderPageView(
                view,
                documentForRender,
                scale,
                generation
            ).catch(function(error) {
                if (generation !== renderingGeneration) {
                    return;
                }

                console.error(
                    'PDFKommentar: Feil ved forhåndsvisning av side ' + pageNumber + ':',
                    error
                );
            });
        }
    }


    async function renderAllPages(targetPage, targetOffset) {
        if (!pdfDocument) {
            return;
        }

        const generation = ++renderingGeneration;
        cancelActiveRendering();

        const documentForRender = pdfDocument;
        const pageCount = documentForRender.numPages;
        const renderScale = scale;
        const safePage = clamp(targetPage || 1, 1, pageCount);

        pagesContainer.innerHTML = '';
        pageViews = [];
        clearSelection();

        for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
            if (
                generation !== renderingGeneration ||
                documentForRender !== pdfDocument
            ) {
                return;
            }

            pageViews.push(createPageView(pageNumber));
        }

        updatePageInfo();

        // Hent kun side 1 for å dimensjonere plassholderne. De andre sidene
        // hentes og rendres først når de blir synlige eller navigeres til.
        pageLayoutsPromise = (async function() {
            const referencePage = await documentForRender.getPage(1);

            if (
                generation !== renderingGeneration ||
                documentForRender !== pdfDocument
            ) {
                return;
            }

            const referenceViewport = referencePage.getViewport({
                scale: renderScale,
            });

            const width = Math.floor(referenceViewport.width);
            const height = Math.floor(referenceViewport.height);

            pageViews.forEach(function(view) {
                view.wrapper.style.width = width + 'px';
                view.wrapper.style.height = height + 'px';
                view.canvas.style.width = width + 'px';
                view.canvas.style.height = height + 'px';
            });

            const firstView = getPageView(1);
            if (firstView) {
                firstView.page = referencePage;
                firstView.viewport = referenceViewport;
            }
        })();

        await pageLayoutsPromise;

        if (
            generation !== renderingGeneration ||
            documentForRender !== pdfDocument
        ) {
            return;
        }

        currentPage = safePage;
        const targetView = getPageView(safePage);

        if (!targetView) {
            return;
        }

        await renderPageView(
            targetView,
            documentForRender,
            renderScale,
            generation
        );

        if (
            generation !== renderingGeneration ||
            documentForRender !== pdfDocument ||
            !targetView.rendered
        ) {
            return;
        }

        const containerRect = viewerContainer.getBoundingClientRect();
        const pageRect = targetView.wrapper.getBoundingClientRect();
        const currentOffset = pageRect.top - containerRect.top;

        viewerContainer.scrollTop += currentOffset - (targetOffset || 12);

        updatePageInfo();
        updateZoomInfo();
        updateCommentNavigation();

        // Bare målsiden og sidene nær den rendres nå. Resten tas ved scrolling.
        renderPagesNearCurrentPage();

        setStatus(
            'PDF åpnet. ' + pageCount + ' sider | ' +
            annotations.length + ' kommentarer. Sider rendres ved behov.'
        );
    }



    // ---------------------------------------------------------
    // Behold synlig side ved zoom
    // ---------------------------------------------------------

    function getCurrentPageOffset() {
        const view = getPageView(currentPage);

        if (!view) {
            return 12;
        }

        const containerRect =
            viewerContainer.getBoundingClientRect();

        const pageRect =
            view.wrapper.getBoundingClientRect();

        return pageRect.top - containerRect.top;
    }

    // ---------------------------------------------------------
    // Kommentarhåndtak
    // ---------------------------------------------------------

    function createHandle(position) {
        const handle = document.createElement('div');

        handle.className =
            'annotationHandle ' + position;

        handle.dataset.handle = position;

        return handle;
    }

    // ---------------------------------------------------------
    // Tegn kommentarer for én side
    // ---------------------------------------------------------

    function renderAnnotationsForPage(view) {
        view.layer.innerHTML = '';

        if (!pdfDocument) {
            return;
        }

        // Vis også en ny kommentar mens den redigeres, før den lagres.
        // pendingAnnotation er bevisst ikke lagt i annotations-listen før lagring.
        const pageAnnotations = annotations.slice();
        if (
            pendingAnnotation &&
            pendingAnnotation.page === view.pageNumber &&
            !pageAnnotations.some(function(item) {
                return item.id === pendingAnnotation.id;
            })
        ) {
            pageAnnotations.push(pendingAnnotation);
        }

        diagramAreas.filter(function(area) { return area.page === view.pageNumber; }).forEach(function(area) {
            const box = document.createElement('div');
            box.className = 'diagramAreaBox' + (selectedDiagramId === area.id ? ' selected' : '');
            box.dataset.diagramId = String(area.id || '');
            box.style.left = (area.x * 100) + '%'; box.style.top = (area.y * 100) + '%';
            box.style.width = (area.width * 100) + '%'; box.style.height = (area.height * 100) + '%';
            box.title = 'Diagramområde';
            box.addEventListener('pointerdown', function(event) {
                event.preventDefault(); event.stopPropagation();
                selectedDiagramId = area.id;
                selectedDiagramDocumentId = navigationHistoryDocumentId;
                selectedDiagramNoteId = activePdfNoteId;
                view.layer.querySelectorAll('.diagramAreaBox.selected').forEach(function(selectedBox) { selectedBox.classList.remove('selected'); });
                box.classList.add('selected');
                updateDeleteCommentButton();
            });
            box.addEventListener('dblclick', function(event) {
                event.preventDefault(); event.stopPropagation();
                selectedDiagramId = area.id;
                selectedDiagramDocumentId = navigationHistoryDocumentId;
                selectedDiagramNoteId = activePdfNoteId;
                sendMessage({ type: 'openDiagramEditor', id: area.id }).then(function(response) {
                    if (!response || response.error) throw new Error(response && response.error || 'Diagrammet kunne ikke åpnes.');
                    if (!window.PDFKDiagramEditor) throw new Error('Diagrameditoren er ikke tilgjengelig.');
                    window.PDFKDiagramEditor.open(response);
                }).catch(function(error) { setStatus('Kunne ikke åpne diagrammet: ' + String(error && error.message || error)); });
            });
            view.layer.appendChild(box);
        });

        pageAnnotations.forEach(function(annotation) {
            if (annotation.page !== view.pageNumber) {
                return;
            }

            const isPending = !!pendingAnnotation &&
                annotation.id === pendingAnnotation.id;
            const isExtractedText = annotation.type === 'extracted-text';
            const isMathFormula = annotation.type === 'math-formula';

            const box = document.createElement('div');

            box.className = isMathFormula
                ? 'annotationBox mathFormulaBox'
                : isExtractedText
                    ? 'annotationBox extractedTextBox'
                    : 'annotationBox';
            box.style.pointerEvents = (linkMode || crossLinkMode || isPending) ? 'none' : 'auto';

            if (isPending) {
                box.classList.add('pending');
            }

            box.dataset.annotationId = annotation.id;

            if (annotation.id === selectedAnnotationId) {
                box.classList.add('selected');
                box.classList.add('editing');
            }

            box.style.left =
                (annotation.x * 100) + '%';

            box.style.top =
                (annotation.y * 100) + '%';

            box.style.width =
                (annotation.width * 100) + '%';

            box.style.height =
                (annotation.height * 100) + '%';

            box.title = annotation.text;

            if (annotation.id === selectedAnnotationId) {
                [
                    'nw', 'n', 'ne',
                    'e', 'se', 's',
                    'sw', 'w',
                ].forEach(function(position) {
                    box.appendChild(createHandle(position));
                });
            }

            box.addEventListener('pointerenter', function() {
                selectedDiagramId = null; selectedDiagramDocumentId = null; selectedDiagramNoteId = null;
                hoveredAnnotationId = annotation.id;
                updateDeleteCommentButton();
            });

            // Behold siste kommentar under musepekeren som slettemål mens
            // brukeren flytter pekeren fra kommentaren til hovedmenyen.

            box.addEventListener('pointerdown', function(event) {
                if (drawingMode || textSelectionMode || mathMode || linkMode || crossLinkMode) {
                    return;
                }

                event.preventDefault();
                event.stopPropagation();

                const handle =
                    event.target.dataset.handle || null;

                // Enkeltklikk velger kommentaren og starter eventuell flytting,
                // men åpner ikke editoren. Editor åpnes først ved dobbeltklikk.
                selectAnnotation(annotation, false, false);

                startAnnotationInteraction(
                    event,
                    annotation,
                    view,
                    handle
                );
            });

            box.addEventListener('click', function(event) {
                event.stopPropagation();
            });

            box.addEventListener('dblclick', function(event) {
                if (drawingMode || textSelectionMode || mathMode || linkMode || crossLinkMode) {
                    return;
                }

                event.preventDefault();
                event.stopPropagation();
                selectAnnotation(annotation, true, true);
                setStatus('Redigerer kommentar.');
            });

            view.layer.appendChild(box);
        });
        renderAreaLinksForPage(view);
    }

    function renderAnnotations() {
        pageViews.forEach(function(view) {
            renderAnnotationsForPage(view);
        });

        updateCommentNavigation();
    }

    function selectAnnotation(annotation, focusInput, openEditor) {
        selectedDiagramId = null; selectedDiagramDocumentId = null; selectedDiagramNoteId = null;
        selectedAnnotationId = annotation.id;
        hoveredAnnotationId = null;

        // Synkroniser valgt PDF-kommentar med samme kommentar i Markdown-visningen.
        // Navigeringen håndteres asynkront slik at PDF-interaksjonen ikke blokkeres.
        sendMessage({
            type: 'queueMarkdownScroll',
            annotationId: String(annotation.id || ''),
        }).catch(function(error) {
            console.warn('PDFKommentar: Kunne ikke be Markdown-visningen skrolle til kommentaren:', error);
        });

        if (openEditor !== false) {
            openCommentEditor(annotation, false, focusInput);
        } else {
            closeCommentEditor();
        }

        setStatus(
            'Valgt kommentar. Dra rektangelet for å flytte det, ' +
            'eller bruk håndtakene for å endre størrelsen.'
        );

        updateCommentNavigation();
    }

    // ---------------------------------------------------------
    // Flytting og endring av størrelse
    // ---------------------------------------------------------

    function startAnnotationInteraction(
        event,
        annotation,
        view,
        handle
    ) {
        const position = getCanvasPosition(
            event,
            view.canvas
        );

        pointerInteraction = {
            pointerId: event.pointerId,
            annotationId: annotation.id,
            view: view,
            handle: handle,
            startX: position.x,
            startY: position.y,
            startAnnotation: {
                x: annotation.x,
                y: annotation.y,
                width: annotation.width,
                height: annotation.height,
                text: annotation.text,
                method: annotation.method,
            },
            canvasWidth: position.width,
            canvasHeight: position.height,
            moved: false,
        };

        try {
            event.target.setPointerCapture(event.pointerId);
        } catch (error) {
            // Ikke alle elementer støtter pointer capture.
        }

        document.addEventListener(
            'pointermove',
            handleAnnotationPointerMove
        );

        document.addEventListener(
            'pointerup',
            handleAnnotationPointerUp
        );

        document.addEventListener(
            'pointercancel',
            handleAnnotationPointerUp
        );
    }

    function handleAnnotationPointerMove(event) {
        if (!pointerInteraction) {
            return;
        }

        if (event.pointerId !== pointerInteraction.pointerId) {
            return;
        }

        const interaction = pointerInteraction;

        const annotation = annotations.find(function(item) {
            return item.id === interaction.annotationId;
        });

        if (!annotation) {
            return;
        }

        const position = getCanvasPosition(
            event,
            interaction.view.canvas
        );

        const dx =
            (position.x - interaction.startX) /
            interaction.canvasWidth;

        const dy =
            (position.y - interaction.startY) /
            interaction.canvasHeight;

        if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.0001) {
            interaction.moved = true;
        }

        const original = interaction.startAnnotation;

        let left = original.x;
        let top = original.y;
        let right = original.x + original.width;
        let bottom = original.y + original.height;

        if (!interaction.handle) {
            const width = original.width;
            const height = original.height;

            left = clamp(
                original.x + dx,
                0,
                1 - width
            );

            top = clamp(
                original.y + dy,
                0,
                1 - height
            );

            right = left + width;
            bottom = top + height;

        } else {
            const handle = interaction.handle;

            if (handle.indexOf('w') !== -1) {
                left = clamp(
                    original.x + dx,
                    0,
                    right - 0.005
                );
            }

            if (handle.indexOf('e') !== -1) {
                right = clamp(
                    original.x + original.width + dx,
                    left + 0.005,
                    1
                );
            }

            if (handle.indexOf('n') !== -1) {
                top = clamp(
                    original.y + dy,
                    0,
                    bottom - 0.005
                );
            }

            if (handle.indexOf('s') !== -1) {
                bottom = clamp(
                    original.y + original.height + dy,
                    top + 0.005,
                    1
                );
            }
        }

        annotation.x = left;
        annotation.y = top;
        annotation.width = right - left;
        annotation.height = bottom - top;

        renderAnnotationsForPage(interaction.view);
        updateCommentNavigation();
    }

    async function handleAnnotationPointerUp(event) {
        if (!pointerInteraction) {
            return;
        }

        if (event.pointerId !== pointerInteraction.pointerId) {
            return;
        }

        const interaction = pointerInteraction;

        pointerInteraction = null;

        document.removeEventListener(
            'pointermove',
            handleAnnotationPointerMove
        );

        document.removeEventListener(
            'pointerup',
            handleAnnotationPointerUp
        );

        document.removeEventListener(
            'pointercancel',
            handleAnnotationPointerUp
        );

        if (!interaction.moved) {
            return;
        }

        const annotation = annotations.find(function(item) {
            return item.id === interaction.annotationId;
        });

        if (!annotation) {
            return;
        }

        const original = interaction.startAnnotation;

        try {
            // Tekst- og formelområder må analyseres på nytt når rektangelet
            // flyttes eller endrer størrelse. Resultatet oppdaterer samme ID.
            if (annotation.type === 'extracted-text') {
                const canvasWidth = interaction.view.canvas.clientWidth;
                const canvasHeight = interaction.view.canvas.clientHeight;
                const selection = {
                    left: annotation.x * canvasWidth,
                    top: annotation.y * canvasHeight,
                    right: (annotation.x + annotation.width) * canvasWidth,
                    bottom: (annotation.y + annotation.height) * canvasHeight,
                };
                const refreshed = await extractPdfTextFromArea(
                    interaction.view, selection, annotation
                );
                if (!refreshed) {
                    throw new Error('Teksten kunne ikke hentes på nytt fra det justerte området.');
                }
            }

            setStatus('Lagrer endret område og oppdatert resultat ...');
            await persistAnnotations();

            if (selectedAnnotationId === annotation.id) {
                originalAnnotation = Object.assign({}, annotation);
            }

            updateCommentNavigation();
            setStatus(annotation.type === 'extracted-text'
                ? 'Området er oppdatert. Teksten er hentet på nytt og lagret.'
                : 'Rektangelet er oppdatert og lagret.');

        } catch (error) {
            annotation.x = original.x;
            annotation.y = original.y;
            annotation.width = original.width;
            annotation.height = original.height;
            annotation.text = original.text;
            if (original.method === undefined) delete annotation.method;
            else annotation.method = original.method;

            if (selectedAnnotationId === annotation.id) {
                openCommentEditor(annotation, false, false);
            }
            renderAnnotations();

            setStatus(
                'Kunne ikke oppdatere området: ' + String(error)
            );
        }
    }

    // ---------------------------------------------------------
    // Tegn ny markering på en valgfri side
    // ---------------------------------------------------------

    function updateSelectionElement(
        element,
        x1,
        y1,
        x2,
        y2
    ) {
        if (!element) {
            return;
        }

        const left = Math.min(x1, x2);
        const top = Math.min(y1, y2);
        const width = Math.abs(x2 - x1);
        const height = Math.abs(y2 - y1);

        element.style.left = left + 'px';
        element.style.top = top + 'px';
        element.style.width = width + 'px';
        element.style.height = height + 'px';
    }


async function extractPdfTextFromArea(view, selection, targetAnnotation) {
    try {
        setStatus('Henter tekst fra PDF-området...');

        const page = view.page ||
            await pdfDocument.getPage(view.pageNumber);

        const viewport = view.viewport;

        if (!viewport) {
            throw new Error(
                'PDF-sidens koordinater er ikke tilgjengelige.'
            );
        }

        const canvasWidth = view.canvas.clientWidth;
        const canvasHeight = view.canvas.clientHeight;

        if (canvasWidth <= 0 || canvasHeight <= 0) {
            throw new Error(
                'PDF-sidens visningsstørrelse er ugyldig.'
            );
        }

        const textContent = await page.getTextContent();

        const words = [];

        textContent.items.forEach(function(item) {
            if (
                !item.str ||
                !item.str.trim() ||
                !item.transform
            ) {
                return;
            }

            const transform = item.transform;
            const viewportTransform = viewport.transform;

            const a =
                viewportTransform[0] * transform[0] +
                viewportTransform[2] * transform[1];

            const b =
                viewportTransform[1] * transform[0] +
                viewportTransform[3] * transform[1];

            const c =
                viewportTransform[0] * transform[2] +
                viewportTransform[2] * transform[3];

            const d =
                viewportTransform[1] * transform[2] +
                viewportTransform[3] * transform[3];

            const e =
                viewportTransform[0] * transform[4] +
                viewportTransform[2] * transform[5] +
                viewportTransform[4];

            const f =
                viewportTransform[1] * transform[4] +
                viewportTransform[3] * transform[5] +
                viewportTransform[5];

            const fontHeight = Math.sqrt(c * c + d * d);
            const directionLength = Math.sqrt(a * a + b * b);

            if (fontHeight <= 0 || directionLength <= 0) {
                return;
            }

            const textWidth =
                (item.width || 0) * viewport.scale;

            if (textWidth <= 0) {
                return;
            }

            const directionX = a / directionLength;
            const directionY = b / directionLength;

            const upX = c / fontHeight;
            const upY = d / fontHeight;

            const matches = [];
            const expression = /\S+/g;
            let match;

            while ((match = expression.exec(item.str)) !== null) {
                matches.push({
                    text: match[0],
                    start: match.index,
                    end: match.index + match[0].length,
                });
            }

            matches.forEach(function(word) {
                const startRatio =
                    word.start / item.str.length;

                const endRatio =
                    word.end / item.str.length;

                const leftDistance =
                    textWidth * startRatio;

                const rightDistance =
                    textWidth * endRatio;

                const x1 =
                    e + directionX * leftDistance;

                const y1 =
                    f + directionY * leftDistance;

                const x2 =
                    e + directionX * rightDistance;

                const y2 =
                    f + directionY * rightDistance;

                const corners = [
                    { x: x1, y: y1 },
                    { x: x2, y: y2 },
                    {
                        x: x1 + upX * fontHeight,
                        y: y1 + upY * fontHeight,
                    },
                    {
                        x: x2 + upX * fontHeight,
                        y: y2 + upY * fontHeight,
                    },
                ];

                const xs = corners.map(function(point) {
                    return point.x;
                });

                const ys = corners.map(function(point) {
                    return point.y;
                });

                words.push({
                    text: word.text,
                    left: Math.min.apply(null, xs),
                    top: Math.min.apply(null, ys),
                    right: Math.max.apply(null, xs),
                    bottom: Math.max.apply(null, ys),
                });
            });
        });

        // Ta bare med ord der hele tekstboksen ligger innenfor
        // markeringen. Ord som berører eller krysser rammekanten
        // skal utelates, ikke føre til at rammen endres.
        const selectedWords = words.filter(function(word) {
            return (
                word.left >= selection.left &&
                word.top >= selection.top &&
                word.right <= selection.right &&
                word.bottom <= selection.bottom
            );
        });

        // --------------------------------------------------
        // PDF-TEKST FINNES
        // --------------------------------------------------

        if (selectedWords.length > 0) {
            selectedWords.sort(function(a, b) {
                const centerA = (a.top + a.bottom) / 2;
                const centerB = (b.top + b.bottom) / 2;

                if (Math.abs(centerA - centerB) > 5) {
                    return centerA - centerB;
                }

                return a.left - b.left;
            });

            const lines = [];

            selectedWords.forEach(function(word) {
                const centerY = (word.top + word.bottom) / 2;
                const wordHeight = word.bottom - word.top;

                let targetLine = null;

                for (let i = 0; i < lines.length; i++) {
                    const difference = Math.abs(
                        lines[i].centerY - centerY
                    );

                    const tolerance = Math.max(
                        4,
                        Math.min(lines[i].height, wordHeight) * 0.5
                    );

                    if (difference <= tolerance) {
                        targetLine = lines[i];
                        break;
                    }
                }

                if (!targetLine) {
                    targetLine = {
                        centerY: centerY,
                        height: wordHeight,
                        words: [],
                    };

                    lines.push(targetLine);
                }

                targetLine.words.push(word);

                targetLine.centerY =
                    targetLine.words.reduce(function(sum, item) {
                        return sum + (item.top + item.bottom) / 2;
                    }, 0) / targetLine.words.length;

                targetLine.height = Math.max(
                    targetLine.height,
                    wordHeight
                );
            });

            lines.sort(function(a, b) {
                return a.centerY - b.centerY;
            });

            const extractedText = lines.map(function(line) {
                line.words.sort(function(a, b) {
                    return a.left - b.left;
                });

                return line.words.map(function(word) {
                    return word.text;
                }).join(' ');
            }).join('\n');

            // Behold alltid brukerens opprinnelige markering. Tekstuttaket
            // skal aldri flytte eller tilpasse kommentarrammen etter tekstens
            // faktiske utstrekning.
            const newAnnotation = targetAnnotation || {};
            Object.assign(newAnnotation, {
                id: targetAnnotation ? targetAnnotation.id : String(Date.now()) +
                    '_' + Math.random().toString(36).substring(2, 9),
                page: view.pageNumber,
                x: selection.left / canvasWidth,
                y: selection.top / canvasHeight,
                width: (selection.right - selection.left) / canvasWidth,
                height: (selection.bottom - selection.top) / canvasHeight,
                text: extractedText,
                type: 'extracted-text',
                method: 'pdf',
                createdAt: targetAnnotation ? targetAnnotation.createdAt : Date.now(),
            });

            openCommentEditor(newAnnotation, !targetAnnotation, false);

            setStatus(
                'Hentet tekst fra ' +
                selectedWords.length +
                ' ord på side ' +
                view.pageNumber +
                '. Kontroller teksten og lagre.'
            );

            return true;
        }

        // --------------------------------------------------
        // INGEN PDF-TEKST: BRUK OCR
        // --------------------------------------------------

        // --------------------------------------------------
        // VENT PÅ OCR-INITIALISERING VED BEHOV
        // --------------------------------------------------

        if (!ocrWorker || !ocrReady) {
            setStatus(
                'Fant ingen PDF-tekst. Klargjør OCR-motoren...'
            );

            try {
                await initializeOcr();
            } catch (error) {
                console.error(
                    'PDFKommentar: Kunne ikke klargjøre OCR:',
                    error
                );

                setStatus(
                    'OCR kunne ikke startes: ' +
                    (error && error.message
                        ? error.message
                        : String(error))
                );

                return false;
            }
        }

        if (!ocrWorker || !ocrReady) {
            setStatus(
                'OCR-motoren er fortsatt ikke tilgjengelig.'
            );

            return false;
        }

        setStatus(
            'Fant ingen PDF-tekst. Leser området med OCR...'
        );

        // Bruk den eksisterende PDF-renderingen som grunnlag.
        // Selection-koordinatene er i visningskoordinater.
        const scaleX =
            view.canvas.width / canvasWidth;

        const scaleY =
            view.canvas.height / canvasHeight;

        const left = Math.max(
            0,
            Math.floor(selection.left * scaleX)
        );

        const top = Math.max(
            0,
            Math.floor(selection.top * scaleY)
        );

        const right = Math.min(
            view.canvas.width,
            Math.ceil(selection.right * scaleX)
        );

        const bottom = Math.min(
            view.canvas.height,
            Math.ceil(selection.bottom * scaleY)
        );

        const cropWidth = right - left;
        const cropHeight = bottom - top;

        if (cropWidth <= 0 || cropHeight <= 0) {
            throw new Error(
                'Det markerte området har ugyldig størrelse.'
            );
        }

        const ocrCanvas = document.createElement('canvas');

        // Litt oppskalering gir OCR bedre lesbarhet.
        const ocrScale = 2;

        ocrCanvas.width = cropWidth * ocrScale;
        ocrCanvas.height = cropHeight * ocrScale;

        const ocrContext = ocrCanvas.getContext('2d');

        if (!ocrContext) {
            throw new Error(
                'Kunne ikke opprette canvas for OCR.'
            );
        }

        ocrContext.imageSmoothingEnabled = true;
        ocrContext.imageSmoothingQuality = 'high';

        ocrContext.drawImage(
            view.canvas,
            left,
            top,
            cropWidth,
            cropHeight,
            0,
            0,
            ocrCanvas.width,
            ocrCanvas.height
        );

        setStatus(
            'OCR analyserer det markerte området...'
        );

        const recognitionResult = await ocrWorker.recognize(
            ocrCanvas
        );

        const ocrText =
            recognitionResult &&
            recognitionResult.data &&
            recognitionResult.data.text
                ? recognitionResult.data.text.trim()
                : '';

        if (!ocrText) {
            setStatus(
                'OCR fant ingen lesbar tekst i området.'
            );

            return false;
        }

        // Ved ny analyse oppdateres eksisterende kommentar og ID.
        const newAnnotation = targetAnnotation || {};
        Object.assign(newAnnotation, {
            id: targetAnnotation ? targetAnnotation.id : String(Date.now()) +
                '_' + Math.random().toString(36).substring(2, 9),
            page: view.pageNumber,
            x: selection.left / canvasWidth,
            y: selection.top / canvasHeight,
            width: (selection.right - selection.left) / canvasWidth,
            height: (selection.bottom - selection.top) / canvasHeight,
            text: ocrText,
            type: 'extracted-text',
            method: 'ocr',
            createdAt: targetAnnotation ? targetAnnotation.createdAt : Date.now(),
        });

        openCommentEditor(newAnnotation, !targetAnnotation, false);

        setStatus(
            'OCR hentet tekst fra side ' +
            view.pageNumber +
            '. Kontroller teksten og lagre.'
        );
        return true;

    } catch (error) {
        console.error(
            'Feil ved uttrekk av PDF-tekst/OCR:',
            error
        );

        setStatus(
            'Kunne ikke hente tekst: ' +
            (error && error.message
                ? error.message
                : error)
        );
        return false;
    }
}


    async function extractMathFormulaFromArea(view, selection, targetAnnotation) {
        const latex = String(pendingClipboardLatex || '').trim();
        pendingClipboardLatex = '';
        if (!latex) {
            setStatus('Utklippstavlen er tom. Ingen formel ble lagt inn.');
            return false;
        }

        const annotation = targetAnnotation || {
            id: String(Date.now()) + '_' + Math.random().toString(36).substring(2, 9),
            createdAt: Date.now(),
        };
        Object.assign(annotation, {
            page: view.pageNumber,
            x: selection.left / selection.canvasWidth,
            y: selection.top / selection.canvasHeight,
            width: (selection.right - selection.left) / selection.canvasWidth,
            height: (selection.bottom - selection.top) / selection.canvasHeight,
            text: latex,
            type: 'math-formula',
        });

        try {
            if (!targetAnnotation) annotations.push(annotation);
            await persistAnnotations();
            selectedAnnotationId = annotation.id;
            renderAnnotations();
            updateCommentNavigation();
            setStatus('Forhåndskopiert LaTeX-formel er limt inn og lagret i notatet.');
            return true;
        } catch (error) {
            if (!targetAnnotation) {
                annotations = annotations.filter(item => item.id !== annotation.id);
            }
            setStatus('Kunne ikke lagre LaTeX-formelen: ' + String(error));
            return false;
        }
    }


    function makeAreaLinkId() { return 'lnk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10); }

    function setCrossLinkMode(enabled, phase) {
        if (enabled && linkMode) setLinkMode(false);
        if (enabled && drawingMode) setDrawingMode(false);
        if (enabled && diagramDrawingMode) setDiagramDrawingMode(false);
        if (enabled && textSelectionMode) setTextSelectionMode(false);
        if (enabled && mathMode) setMathMode(false);
        crossLinkMode = !!enabled;
        if (typeof phase === 'number') crossLinkPhase = phase;
        if (!crossLinkMode) {
            if (crossLinkPhase === 1) sendMessage({ type:'cancelCrossPdfLink' }).catch(function() {});
            crossLinkPhase = 0;
        }
        crossPdfLinkButton.classList.toggle('active', crossLinkMode);
        crossPdfLinkButton.textContent = !crossLinkMode ? 'Krysslenke' : (crossLinkPhase === 0 ? 'Marker 1' : 'Marker 2');
        crossPdfLinkButton.title = !crossLinkMode ? 'Opprett lenke til et område i et annet Joplin-notat' :
            (crossLinkPhase === 0 ? 'Marker kildeområdet i dette dokumentet' : 'Åpne et annet notat og marker målområdet');
        crossPdfLinkHint.textContent = !crossLinkMode ? '' : (crossLinkPhase === 0 ? 'Velg kildeområde' : 'Velg målområde i annet notat');
        pageViews.forEach(function(view) { view.wrapper.classList.toggle('drawing', crossLinkMode || (linkMode && !linkEditId)); });
        if (crossLinkMode) {
            clearSelectedAnnotation(true);
            setStatus(crossLinkPhase === 0 ? 'Marker kildeområdet i dette dokumentet.' : 'Åpne et annet Joplin-notat og marker målområdet.');
        } else if (pdfDocument) {
            setStatus('Krysslenke deaktivert.');
        }
        renderAnnotations();
    }

    function setLinkMode(enabled, editId) {
        if (enabled && diagramDrawingMode) setDiagramDrawingMode(false);
        if (enabled && crossLinkMode) setCrossLinkMode(false);
        if (enabled && drawingMode) setDrawingMode(false);
        if (enabled && textSelectionMode) setTextSelectionMode(false);
        if (enabled && mathMode) setMathMode(false);
        linkMode = !!enabled;
        linkEditId = editId || null;
        linkPhase = 0;
        pendingLinkSource = null;
        if (editId) {
            selectedAreaLinkId = editId;
            selectedAnnotationId = null;
            hoveredAnnotationId = null;
            closeCommentEditor();
        } else if (enabled) {
            selectedAreaLinkId = null;
        } else {
            selectedAreaLinkId = null;
        }
        createPdfLinkButton.classList.toggle('active', linkMode);
        createPdfLinkButton.textContent = linkMode ? 'Avbryt' : 'Lenke';
        pageViews.forEach(function(view) {
            view.wrapper.classList.toggle('drawing', linkMode && !editId);
            view.layer.querySelectorAll('.annotationBox').forEach(function(box) {
                box.style.pointerEvents = linkMode ? 'none' : 'auto';
            });
        });
        if (!linkMode) {
            pageViews.forEach(function(view) { view.wrapper.classList.remove('drawing'); });
        }
        renderAnnotations();
        updateDeleteCommentButton();
        setStatus(!linkMode ? 'Lenkemodus deaktivert.' : (editId
            ? 'Juster begge områdene med kontrollpunktene. «Slett kommentar» sletter hele lenkeparet. Klikk «Lenke» for å avslutte.'
            : 'Marker kildeområdet, deretter målområdet.'));
    }

    function makePdfLinkAreaDraggable(element, link, which) {
        let drag = null;
        element.addEventListener('pointerdown', function(event) {
            if (!linkMode || !linkEditId || link.id !== linkEditId || event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            const view = getPageView(which === 'source' ? link.sourcePage : link.targetPage);
            if (!view) return;
            const rect = view.canvas.getBoundingClientRect();
            drag = {
                pointerId:event.pointerId, startX:event.clientX, startY:event.clientY,
                x:which === 'source' ? link.sourceX : link.targetX,
                y:which === 'source' ? link.sourceY : link.targetY,
                w:which === 'source' ? link.sourceW : link.targetW,
                h:which === 'source' ? link.sourceH : link.targetH,
                rect:rect, view:view, handle:event.target.dataset.handle || null
            };
            try { element.setPointerCapture(event.pointerId); } catch (_) {}
        });
        element.addEventListener('pointermove', function(event) {
            if (!drag || drag.pointerId !== event.pointerId) return;
            const dx = (event.clientX - drag.startX) / Math.max(1, drag.rect.width);
            const dy = (event.clientY - drag.startY) / Math.max(1, drag.rect.height);
            let left=drag.x, top=drag.y, right=drag.x+drag.w, bottom=drag.y+drag.h;
            const h=drag.handle;
            if (!h) { left=clamp(drag.x+dx,0,1-drag.w); top=clamp(drag.y+dy,0,1-drag.h); right=left+drag.w; bottom=top+drag.h; }
            else {
                if (h.indexOf('w')>=0) left=clamp(drag.x+dx,0,right-0.005);
                if (h.indexOf('e')>=0) right=clamp(drag.x+drag.w+dx,left+0.005,1);
                if (h.indexOf('n')>=0) top=clamp(drag.y+dy,0,bottom-0.005);
                if (h.indexOf('s')>=0) bottom=clamp(drag.y+drag.h+dy,top+0.005,1);
            }
            const prefix=which === 'source' ? 'source' : 'target';
            link[prefix+'X']=left; link[prefix+'Y']=top; link[prefix+'W']=right-left; link[prefix+'H']=bottom-top;
            element.style.left=(left*100)+'%'; element.style.top=(top*100)+'%';
            element.style.width=((right-left)*100)+'%'; element.style.height=((bottom-top)*100)+'%';
        });
        element.addEventListener('pointerup', function(event) {
            if (!drag || drag.pointerId !== event.pointerId) return;
            const moved = Math.abs(event.clientX-drag.startX)+Math.abs(event.clientY-drag.startY)>2;
            drag=null;
            if (moved) saveAreaLinks().then(function(){ setLinkMode(true, link.id); }).catch(function(err){ setStatus('Feil ved lagring av lenke: '+String(err)); });
        });
        element.addEventListener('pointercancel', function(){ drag=null; });
    }

    function renderAreaLinksForPage(view) {
        // Vis kildeområdet umiddelbart etter at det er tegnet, mens brukeren
        // velger målområdet. Markeringen er midlertidig og lagres først når
        // begge områdene i lenkeparet er definert.
        if (linkMode && linkPhase === 1 && pendingLinkSource && pendingLinkSource.page === view.pageNumber) {
            const pendingBox = document.createElement('div');
            pendingBox.className = 'pdfAreaLink pending';
            pendingBox.style.cssText = 'position:absolute;box-sizing:border-box;background:rgba(150,150,150,.20);border:1.5px dashed #555;border-radius:2px;z-index:8;pointer-events:none;';
            pendingBox.style.left = (pendingLinkSource.x * 100) + '%';
            pendingBox.style.top = (pendingLinkSource.y * 100) + '%';
            pendingBox.style.width = (pendingLinkSource.width * 100) + '%';
            pendingBox.style.height = (pendingLinkSource.height * 100) + '%';
            view.layer.appendChild(pendingBox);
        }

        crossLinks.forEach(function(link) {
            if (link.sourcePage !== view.pageNumber) return;
            const box = document.createElement('div');
            box.className = 'pdfAreaLink pdfCrossNoteLink';
            box.style.cssText = 'position:absolute;box-sizing:border-box;background:rgba(255,210,45,.20);border:2px solid #d3a500;border-radius:2px;cursor:pointer;z-index:9;pointer-events:auto;';
            box.style.left = (link.sourceX*100)+'%'; box.style.top = (link.sourceY*100)+'%';
            box.style.width = (link.sourceW*100)+'%'; box.style.height = (link.sourceH*100)+'%';
            box.title = 'Klikk for å åpne målområdet i et annet Joplin-notat';
            box.style.pointerEvents = (drawingMode || textSelectionMode || mathMode || diagramDrawingMode) ? 'none' : 'auto';
            box.addEventListener('click', function(event) {
                event.preventDefault(); event.stopPropagation();
                if (linkMode || crossLinkMode) {
                    deleteCrossLinkPair(link);
                    return;
                }
                navigateToCrossNoteLink(link);
            });
            view.layer.appendChild(box);
        });

        areaLinks.forEach(function(link) {
            ['source','target'].forEach(function(which) {
                const page=which==='source'?link.sourcePage:link.targetPage;
                if (page !== view.pageNumber) return;
                const prefix=which==='source'?'source':'target';
                const box=document.createElement('div');
                box.className='pdfAreaLink';
                box.dataset.pdfLinkId=link.id;
                box.style.cssText='position:absolute;box-sizing:border-box;background:rgba(150,150,150,.20);border:1.5px solid #555;border-radius:2px;cursor:pointer;z-index:8;pointer-events:auto;';
                box.style.left=(link[prefix+'X']*100)+'%'; box.style.top=(link[prefix+'Y']*100)+'%';
                box.style.width=(link[prefix+'W']*100)+'%'; box.style.height=(link[prefix+'H']*100)+'%';
                const editing=linkMode && linkEditId===link.id;
                if (editing) {
                    box.classList.add('selected','editing');
                    ['nw','n','ne','e','se','s','sw','w'].forEach(function(pos){ box.appendChild(createHandle(pos)); });
                }
                box.title=editing?'Dra området eller kontrollpunktene for å justere.':'Klikk én gang for å følge lenken. Dobbeltklikk for å justere begge områdene.';
                let clickTimer=null;
                box.addEventListener('click',function(event){
                    event.preventDefault(); event.stopPropagation();
                    if (linkMode || crossLinkMode) {
                        if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
                        deletePdfAreaLinkPair(link.id);
                        return;
                    }
                    if(clickTimer) return;
                    clickTimer=setTimeout(function(){
                        clickTimer=null;
                        const current=areaLinks.find(function(item){return item.id===link.id;});
                        if(!current) return;
                        navigateToPdfArea(current,which==='source'?'target':'source');
                    },260);
                });
                box.addEventListener('dblclick',function(event){
                    event.preventDefault(); event.stopPropagation();
                    if(clickTimer){clearTimeout(clickTimer);clickTimer=null;}
                    setLinkMode(true,link.id);
                });
                makePdfLinkAreaDraggable(box,link,which);
                view.layer.appendChild(box);
            });
        });
    }

    async function navigateToPdfArea(link, destination) {
        try {
            if (!pdfDocument) throw new Error('PDF-filen er ikke åpnet.');
            const prefix = destination === 'source' ? 'source' : 'target';
            const pageNumber = link[prefix + 'Page'];
            const y = link[prefix + 'Y'];
            const h = link[prefix + 'H'];
            let view = getPageView(pageNumber);
            if (!view) throw new Error('Fant ikke målområdet i PDF-en.');
            if (!view.rendered) {
                await renderPageView(view, pdfDocument, scale, renderingGeneration);
            }
            view = getPageView(pageNumber);
            if (!view || !view.rendered) throw new Error('Målsiden kunne ikke gjengis.');
            currentPage = pageNumber;
            updatePageInfo();
            const containerRect = viewerContainer.getBoundingClientRect();
            const pageRect = view.wrapper.getBoundingClientRect();
            const pageHeight = view.layer.clientHeight || view.canvas.clientHeight || pageRect.height;
            const targetCenter = pageRect.top - containerRect.top + viewerContainer.scrollTop +
                (y + h / 2) * pageHeight;
            const desiredTop = targetCenter - viewerContainer.clientHeight / 2;
            const maxTop = Math.max(0, viewerContainer.scrollHeight - viewerContainer.clientHeight);
            viewerContainer.scrollTo({ top:clamp(desiredTop, 0, maxTop), behavior:'smooth' });
            setStatus('Navigert til det andre lenkeområdet på side ' + pageNumber + '.');
        } catch (error) {
            setStatus('Kunne ikke følge PDF-lenken: ' + (error && error.message ? error.message : String(error)));
        }
    }

    async function navigateToCrossNoteLink(link) {
        try {
            setStatus('Åpner målnotatet ...');
            const opened = await sendMessage({ type:'openCrossPdfLinkTarget', noteId:link.targetNoteId });
            if (!opened || opened.error) throw new Error(opened && opened.error ? opened.error : 'Kunne ikke åpne målnotatet.');
            await new Promise(function(resolve) { setTimeout(resolve, 350); });
            await refreshPdfList({ noteId:link.targetNoteId, autoOpenFirst:false });
            const option = Array.from(pdfSelect.options).find(function(item) {
                return normalizePdfPath(item.dataset.path) === normalizePdfPath(link.targetPath);
            });
            if (!option || option.disabled) throw new Error('Mål-PDF-en finnes ikke lenger i målnotatet.');
            pdfSelect.value = option.value;
            await openSelectedPdf();
            let view = getPageView(link.targetPage);
            if (!view || !view.rendered) await renderAllPages(link.targetPage, 12);
            view = getPageView(link.targetPage);
            if (!view || !view.rendered) throw new Error('Kunne ikke vise målområdet.');
            currentPage = link.targetPage;
            updatePageInfo();
            const containerRect = viewerContainer.getBoundingClientRect();
            const pageRect = view.wrapper.getBoundingClientRect();
            const pageHeight = view.layer.clientHeight || view.canvas.clientHeight || pageRect.height;
            const targetCenter = pageRect.top - containerRect.top + viewerContainer.scrollTop + (link.targetY + link.targetH/2)*pageHeight;
            viewerContainer.scrollTo({ top:clamp(targetCenter-viewerContainer.clientHeight/2,0,Math.max(0,viewerContainer.scrollHeight-viewerContainer.clientHeight)), behavior:'smooth' });
            setStatus('Navigert til krysslenken i målnotatet.');
        } catch (error) {
            setStatus('Kunne ikke følge krysslenken: ' + String(error && error.message || error));
        }
    }

    function deletePdfAreaLinkPair(linkId) {
        const existing = areaLinks.find(function(item) { return item.id === linkId; });
        if (!existing) return;
        areaLinks = areaLinks.filter(function(item) { return item.id !== linkId; });
        saveAreaLinks().then(function() {
            setStatus('Begge områdene i PDF-lenkeparet er slettet.');
        }).catch(function(error) {
            areaLinks.push(existing);
            renderAnnotations();
            setStatus('Kunne ikke slette lenkeparet: ' + String(error && error.message || error));
        });
    }

    function deleteCrossLinkPair(link) {
        if (!link || !link.id) return;
        const previous = crossLinks.slice();
        crossLinks = crossLinks.filter(function(item) { return item.id !== link.id; });
        renderAnnotations();
        sendMessage({ type:'deleteCrossPdfLink', linkId:link.id }).then(function(response) {
            if (!response || response.error || response.type !== 'crossPdfLinkDeleted') {
                throw new Error(response && response.error ? response.error : 'Kunne ikke slette krysslenken.');
            }
            setStatus('Begge områdene i krysslenken er slettet.');
        }).catch(function(error) {
            crossLinks = previous;
            renderAnnotations();
            setStatus('Kunne ikke slette krysslenken: ' + String(error && error.message || error));
        });
    }

    function saveAreaLinks() {
        return sendMessage({ type:'savePdfAreaLinks', links:areaLinks }).then(function(response) {
            if (!response || response.error || response.type !== 'pdfAreaLinksSaved') {
                throw new Error(response && response.error ? response.error : 'Kunne ikke lagre PDF-lenkene.');
            }
            areaLinks = response.links || areaLinks;
            renderAnnotations();
            return response;
        });
    }

    function attachPageEvents(view) {
        view.canvas.addEventListener('pointerdown', function(event) {
            if (
                (!drawingMode && !diagramDrawingMode && !textSelectionMode && !mathMode && !linkMode && !crossLinkMode) ||
                !pdfDocument
            ) {
                return;
            }

            event.preventDefault();

            const position = getCanvasPosition(
                event,
                view.canvas
            );

            drawingStart = {
                view: view,
                x: position.x,
                y: position.y,
                width: position.width,
                height: position.height,
                pointerId: event.pointerId,
            };

            selectionElement = document.createElement('div');

            selectionElement.className = linkMode ? 'selectionRect pdfLinkSelection' : diagramDrawingMode ? 'selectionRect diagramSelection' : mathMode
                ? 'selectionRect mathSelection'
                : textSelectionMode
                    ? 'selectionRect textSelection'
                    : 'selectionRect';

            view.layer.appendChild(selectionElement);

            updateSelectionElement(
                selectionElement,
                drawingStart.x,
                drawingStart.y,
                drawingStart.x,
                drawingStart.y
            );

            try {
                view.canvas.setPointerCapture(event.pointerId);
            } catch (error) {
                // Pointer capture er ikke tilgjengelig.
            }
        });

        view.canvas.addEventListener('pointermove', function(event) {
            if (
                (!drawingMode && !diagramDrawingMode && !textSelectionMode && !mathMode && !linkMode && !crossLinkMode) ||
                !drawingStart ||
                !selectionElement ||
                drawingStart.view !== view ||
                drawingStart.pointerId !== event.pointerId
            ) {
                return;
            }

            const position = getCanvasPosition(
                event,
                view.canvas
            );

            updateSelectionElement(
                selectionElement,
                drawingStart.x,
                drawingStart.y,
                position.x,
                position.y
            );
        });

        view.canvas.addEventListener('pointerup', function(event) {
            if (
                (!drawingMode && !diagramDrawingMode && !textSelectionMode && !mathMode && !linkMode && !crossLinkMode) ||
                !drawingStart ||
                drawingStart.view !== view ||
                drawingStart.pointerId !== event.pointerId
            ) {
                return;
            }

            const start = drawingStart;

            const isDiagramSelection = diagramDrawingMode;
            const isTextSelection = textSelectionMode;
            const isMathSelection = mathMode;
            const isCrossLinkSelection = crossLinkMode;

            const position = getCanvasPosition(
                event,
                view.canvas
            );

            const left = Math.min(start.x, position.x);
            const top = Math.min(start.y, position.y);

            const width = Math.abs(position.x - start.x);
            const height = Math.abs(position.y - start.y);

            const canvasWidth = start.width;
            const canvasHeight = start.height;

            clearSelection();

            if (isDiagramSelection) {
                if (width < 5 || height < 5 || canvasWidth <= 0 || canvasHeight <= 0) { setStatus('Diagramområdet var for lite. Dra et større rektangel eller trykk Diagram for å avbryte.'); return; }
                setDiagramDrawingMode(false);
                const pdfArea = { page: view.pageNumber, x: left / canvasWidth, y: top / canvasHeight, width: width / canvasWidth, height: height / canvasHeight };
                diagramButton.disabled = true;
                sendMessage({ type: 'createDiagram', pdfArea: pdfArea }).then(function(response) {
                    if (response && response.error) throw new Error(response.error);
                    window.PDFKDiagramEditor.open(response);
                }).catch(function(error) { setStatus('Kunne ikke opprette diagram: ' + String(error && error.message || error)); }).finally(function() { diagramButton.disabled = !pdfDocument; });
                return;
            }

            if (isCrossLinkSelection) {
                if (width < 5 || height < 5 || canvasWidth <= 0 || canvasHeight <= 0) { setStatus('Området var for lite. Prøv igjen.'); return; }
                const area = { page:view.pageNumber, x:left/canvasWidth, y:top/canvasHeight, width:width/canvasWidth, height:height/canvasHeight };
                if (crossLinkPhase === 0) {
                    sendMessage({ type:'beginCrossPdfLink', area:area }).then(function(response) {
                        if (!response || response.error || response.type !== 'crossPdfLinkPending') throw new Error(response && response.error ? response.error : 'Kunne ikke lagre kildeområdet.');
                        setCrossLinkMode(true, 1);
                    }).catch(function(error) { setCrossLinkMode(false); setStatus('Krysslenke kunne ikke startes: ' + String(error && error.message || error)); });
                    return;
                }
                sendMessage({ type:'completeCrossPdfLink', area:area }).then(function(response) {
                    if (!response || response.error || response.type !== 'crossPdfLinkSaved') throw new Error(response && response.error ? response.error : 'Kunne ikke opprette krysslenken.');
                    setCrossLinkMode(false);
                    setStatus('Krysslenke opprettet.');
                    refreshPdfList({ noteId: currentNoteId, autoOpenFirst:false });
                }).catch(function(error) { setStatus('Krysslenke kunne ikke opprettes: ' + String(error && error.message || error)); });
                return;
            }

            if (linkMode) {
                if (width < 5 || height < 5 || canvasWidth <= 0 || canvasHeight <= 0) { setStatus('Lenkeområdet var for lite. Prøv igjen.'); return; }
                const area={page:view.pageNumber,x:left/canvasWidth,y:top/canvasHeight,width:width/canvasWidth,height:height/canvasHeight};
                if (linkPhase===0) {
                    pendingLinkSource=area;
                    linkPhase=1;
                    renderAnnotations();
                    setStatus('Kildeområdet vises. Marker nå målområdet.');
                    return;
                }
                const source=pendingLinkSource;
                const item={id:linkEditId||makeAreaLinkId(),sourcePage:source.page,sourceX:source.x,sourceY:source.y,sourceW:source.width,sourceH:source.height,targetPage:area.page,targetX:area.x,targetY:area.y,targetW:area.width,targetH:area.height};
                if(linkEditId){const idx=areaLinks.findIndex(x=>x.id===linkEditId);if(idx>=0)areaLinks[idx]=item;else areaLinks.push(item);}else areaLinks.push(item);
                setLinkMode(false); saveAreaLinks().then(()=>setStatus('PDF-lenken er lagret.')).catch(err=>setStatus('Feil ved lagring av lenke: '+String(err))); return;
            }

            if (
                width < 5 ||
                height < 5 ||
                canvasWidth <= 0 ||
                canvasHeight <= 0
            ) {
                setStatus(
                    'Markeringen var for liten. Prøv igjen.'
                );
                return;
            }

            if (isTextSelection) {
                setTextSelectionMode(false);

                extractPdfTextFromArea(view, {
                    left: left,
                    top: top,
                    right: left + width,
                    bottom: top + height,
                });

                return;
            }

            if (isMathSelection) {
                setMathMode(false);

                extractMathFormulaFromArea(view, {
                    left: left,
                    top: top,
                    right: left + width,
                    bottom: top + height,
                    canvasWidth: canvasWidth,
                    canvasHeight: canvasHeight,
                });

                return;
            }

                const newAnnotation = {
                    id: String(Date.now()) +
                        '_' + Math.random().toString(36).substring(2, 9),

                    page: view.pageNumber,

                    x: left / canvasWidth,
                    y: top / canvasHeight,

                    width: width / canvasWidth,
                    height: height / canvasHeight,

                    text: '',
                    type: 'comment',
                    createdAt: Date.now(),
                };

            setDrawingMode(false);

            openCommentEditor(newAnnotation, true);

            setStatus(
                'Skriv kommentaren til det markerte området.'
            );
        });

        view.canvas.addEventListener('pointercancel', function(event) {
            if (
                drawingStart &&
                drawingStart.view === view &&
                drawingStart.pointerId === event.pointerId
            ) {
                clearSelection();
                if (diagramDrawingMode) setDiagramDrawingMode(false);
            }
        });
    }

    // ---------------------------------------------------------
    // Navigering med sidetall
    // ---------------------------------------------------------



    async function navigateToPageNumber() {
        if (!pdfDocument) {
            return;
        }

        const pageNumber = Number(pageNumberInput.value);

        if (
            !Number.isInteger(pageNumber) ||
            pageNumber < 1 ||
            pageNumber > pdfDocument.numPages
        ) {
            updatePageInfo();
            setStatus('Ugyldig sidetall.');
            return;
        }

        selectedAnnotationId = null;
        closeCommentEditor();
        renderAnnotations();

        const view = getPageView(pageNumber);

        if (!view) {
            updatePageInfo();
            setStatus('Siden er ikke tilgjengelig.');
            return;
        }

        pageNavigationInProgress = true;

        try {
            // Vent til alle sidene har fått riktig størrelse.
            if (pageLayoutsPromise) {
                await pageLayoutsPromise;
            }

            if (!pdfDocument || !view.wrapper.isConnected) {
                return;
            }

            if (!view.rendered) {
                setStatus('Gjør klar side ' + pageNumber + ' ...');

                await renderPageView(
                    view,
                    pdfDocument,
                    scale,
                    renderingGeneration
                );
            }

            if (!view.rendered) {
                setStatus('Kunne ikke vise den valgte siden.');
                return;
            }

            currentPage = pageNumber;
            updatePageInfo();

            scrollToPage(pageNumber);

            currentPage = pageNumber;
            updatePageInfo();

        } catch (error) {
            setStatus(
                'Feil ved navigering til side: ' + String(error)
            );

        } finally {
            pageNavigationInProgress = false;
        }
    }



    // ---------------------------------------------------------
    // Navigering med kommentarnummer
    // ---------------------------------------------------------

    async function navigateToCommentNumber() {
        if (!pdfDocument) {
            return;
        }

        const sorted = getSortedAnnotations();
        const commentNumber = Number(commentNumberInput.value);

        if (
            !Number.isInteger(commentNumber) ||
            commentNumber < 1 ||
            commentNumber > sorted.length
        ) {
            updateCommentNavigation();
            setStatus('Ugyldig kommentarnummer.');
            return;
        }

        const annotation = sorted[commentNumber - 1];

        closeCommentEditor();

        const existingView = getPageView(annotation.page);

        // Rask navigering dersom siden allerede er gjengitt.
        if (existingView && existingView.rendered) {
            selectAnnotation(annotation, false);
            scrollToAnnotation(annotation);
            updateCommentNavigation();
            return;
        }

        // Hvis siden ikke er tilgjengelig ennå, bruk eksisterende rendering.
        setStatus(
            'Gjør klar side ' + annotation.page + ' ...'
        );

        try {
            await renderAllPages(annotation.page, 12);

            const view = getPageView(annotation.page);

            if (!view || !view.rendered) {
                updateCommentNavigation();
                setStatus('Kunne ikke vise siden til kommentaren.');
                return;
            }

            selectAnnotation(annotation, false);
            scrollToAnnotation(annotation);

            updateCommentNavigation();

        } catch (error) {
            updateCommentNavigation();
            setStatus(
                'Feil ved navigering til kommentar: ' + String(error)
            );
        }
    }


    // ---------------------------------------------------------
    // Sidebytte
    // ---------------------------------------------------------

    function changePage(direction) {
        if (!pdfDocument) {
            return;
        }

        const nextPage = clamp(
            currentPage + direction,
            1,
            pdfDocument.numPages
        );

        if (nextPage === currentPage) {
            return;
        }

        selectedAnnotationId = null;
        closeCommentEditor();
        renderAnnotations();
        updateCommentNavigation();

        scrollToPage(nextPage);
    }

    // ---------------------------------------------------------
    // Zoom
    // ---------------------------------------------------------

    async function changeZoom(amount) {
        // Ikke blokker zoom mens PDF-sidene gjengis.
        if (!pdfDocument) {
            return;
        }

        const targetPage = currentPage;
        const targetOffset = getCurrentPageOffset();

        scale = Math.max(
            0.10,
            Math.min(3.0, scale + amount)
        );

        updateZoomInfo();

        setStatus('Oppdaterer visning ...');

        try {
            await renderAllPages(targetPage, targetOffset);
        } catch (error) {
            setStatus(
                'Feil ved oppdatering av visning: ' + String(error)
            );
        }
    }

    // ---------------------------------------------------------
    // Tilpass bredde
    // ---------------------------------------------------------

    async function fitToWidth() {
        if (!pdfDocument) {
            return;
        }

        try {
            const page = await pdfDocument.getPage(currentPage);

            const viewport = page.getViewport({
                scale: 1,
            });

            const availableWidth = Math.max(
                100,
                viewerContainer.clientWidth - 40
            );

            const targetScale = availableWidth / viewport.width;

            const targetPage = currentPage;
            const targetOffset = getCurrentPageOffset();

            scale = clamp(targetScale, 0.10, 3.0);

            updateZoomInfo();

            setStatus('Tilpasser PDF til vindusbredden ...');

            await renderAllPages(targetPage, targetOffset);

        } catch (error) {
            setStatus(
                'Feil ved tilpasning av bredde: ' + String(error)
            );
        }
    }

    // ---------------------------------------------------------
    // Lagring av kommentarer
    // ---------------------------------------------------------

    async function persistAnnotations(deletedAnnotationIds) {
        const response = await sendMessage({
            type: 'saveAnnotations',
            annotations: annotations,
            deletedAnnotationIds: Array.isArray(deletedAnnotationIds)
                ? deletedAnnotationIds.slice()
                : [],
        });

        if (!response || response.error) {
            throw new Error(
                response && response.error
                    ? response.error
                    : 'Kunne ikke lagre kommentarene.'
            );
        }

        if (response.type !== 'annotationsSaved') {
            throw new Error(
                'Ugyldig svar ved lagring av kommentarer.'
            );
        }

        annotations = response.annotations || annotations;

        updateCommentNavigation();

        return annotations;
    }

    async function saveComment() {
        const annotationToEdit = pendingAnnotation
            ? null
            : getSelectedAnnotation();

        const currentAnnotation = pendingAnnotation || annotationToEdit;

        if (!currentAnnotation) {
            setStatus('Ingen kommentar er valgt.');
            return;
        }

        const text = commentText.value.trim();

        if (!text) {
            setStatus('Skriv en kommentar før du lagrer.');
            commentText.focus();
            return;
        }

        saveCommentButton.disabled = true;
        deleteCommentButton.disabled = true;

        try {
            let savedAnnotation = null;

            if (pendingAnnotation) {
                const newAnnotation = Object.assign(
                    {},
                    pendingAnnotation,
                    { text: text }
                );

                annotations.push(newAnnotation);
                savedAnnotation = newAnnotation;

                setStatus('Lagrer ny kommentar ...');

            } else {
                annotationToEdit.text = text;
                savedAnnotation = annotationToEdit;

                setStatus('Lagrer endret kommentar ...');
            }

            await persistAnnotations();

            const count = annotations.length;

            closeCommentEditor();

            if (savedAnnotation) {
                selectedAnnotationId = savedAnnotation.id;
            }

            renderAnnotations();
            updateCommentNavigation();

            setStatus('Kommentar lagret. Totalt antall kommentarer: ' + count);

        } catch (error) {
            setStatus(
                'Feil ved lagring av kommentar: ' + String(error)
            );

            console.error(error);

        } finally {
            saveCommentButton.disabled = false;
            updateDeleteCommentButton();
        }
    }

    // ---------------------------------------------------------
    // Slett kommentar
    // ---------------------------------------------------------

    function openPdfImportDialog() {
        if (document.querySelector('.pdfImportOverlay')) return;
        const overlay = document.createElement('div');
        overlay.className = 'pdfImportOverlay';
        const dialog = document.createElement('div');
        dialog.className = 'pdfImportDialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');

        const title = document.createElement('h3');
        title.className = 'pdfImportTitle';
        title.textContent = 'Hent PDF';

        const folderTitle = document.createElement('h4');
        folderTitle.className = 'pdfImportColumnTitle';
        folderTitle.textContent = 'Velg notatbok';
        const folderList = document.createElement('div');
        folderList.className = 'pdfImportList';
        folderList.style.minHeight = '230px';
        const folderColumn = document.createElement('section');
        folderColumn.className = 'pdfImportColumn';
        folderColumn.append(folderTitle, folderList);
        const columns = document.createElement('div');
        columns.className = 'pdfImportColumns';
        columns.style.gridTemplateColumns = '1fr';
        columns.appendChild(folderColumn);

        const folderLine = document.createElement('div');
        folderLine.className = 'pdfImportFolderLine';
        const chooseFolderButton = document.createElement('button');
        chooseFolderButton.textContent = 'Velg mappe';
        const folderPathLabel = document.createElement('span');
        folderPathLabel.className = 'pdfImportFolderPath';
        folderPathLabel.textContent = 'Ingen mappe valgt';
        folderLine.append(chooseFolderButton, folderPathLabel);

        const recursiveLine = document.createElement('label');
        recursiveLine.className = 'pdfImportRecursiveLine';
        const recursiveCheckbox = document.createElement('input');
        recursiveCheckbox.type = 'checkbox';
        recursiveCheckbox.checked = false;
        const recursiveLabel = document.createElement('span');
        recursiveLabel.textContent = 'Undermapper';
        recursiveLine.append(recursiveCheckbox, recursiveLabel);

        const statusLine = document.createElement('div');
        statusLine.className = 'pdfImportStatus';
        const actions = document.createElement('div');
        actions.className = 'pdfImportActions';
        const importButton = document.createElement('button');
        importButton.className = 'pdfImportLinkStyle';
        importButton.textContent = 'Hent PDF';
        importButton.disabled = true;
        const cancelButton = document.createElement('button');
        cancelButton.textContent = 'Avbryt';
        actions.append(importButton, cancelButton);
        dialog.append(title, columns, folderLine, recursiveLine, statusLine, actions);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        let folders = [];
        let selectedFolderId = '';
        let selectedFolderPath = '';
        const expanded = new Set();
        const close = function() { overlay.remove(); };
        cancelButton.addEventListener('click', close);

        function updateImportButton() {
            importButton.disabled = !(selectedFolderId && selectedFolderPath);
        }

        function renderFolders() {
            folderList.replaceChildren();
            const childrenByParent = new Map();
            folders.forEach(function(folder) {
                const parent = folder.parent_id || '';
                if (!childrenByParent.has(parent)) childrenByParent.set(parent, []);
                childrenByParent.get(parent).push(folder);
            });
            childrenByParent.forEach(function(items) {
                items.sort(function(a, b) { return String(a.title || '').localeCompare(String(b.title || ''), 'no'); });
            });
            let count = 0;
            function addChildren(parentId, depth) {
                (childrenByParent.get(parentId || '') || []).forEach(function(folder) {
                    count++;
                    const hasChildren = (childrenByParent.get(folder.id) || []).length > 0;
                    const row = document.createElement('button');
                    row.className = 'pdfImportRow' + (folder.id === selectedFolderId ? ' selected' : '');
                    row.style.paddingLeft = (8 + depth * 16) + 'px';
                    const caret = document.createElement('span');
                    caret.className = 'pdfImportCaret';
                    caret.textContent = hasChildren ? (expanded.has(folder.id) ? '▾' : '▸') : '·';
                    const label = document.createElement('span');
                    label.textContent = '▣  ' + (folder.title || 'Uten navn');
                    row.append(caret, label);
                    row.addEventListener('click', function() {
                        if (hasChildren) {
                            if (expanded.has(folder.id)) expanded.delete(folder.id);
                            else expanded.add(folder.id);
                        }
                        selectedFolderId = folder.id;
                        renderFolders();
                        updateImportButton();
                    });
                    folderList.appendChild(row);
                    if (expanded.has(folder.id)) addChildren(folder.id, depth + 1);
                });
            }
            addChildren('', 0);
            if (!count) {
                const empty = document.createElement('div');
                empty.className = 'pdfImportEmpty';
                empty.textContent = 'Fant ingen notatbøker.';
                folderList.appendChild(empty);
            }
        }

        chooseFolderButton.addEventListener('click', async function() {
            chooseFolderButton.disabled = true;
            statusLine.textContent = 'Åpner mappevelger…';
            try {
                const result = await sendMessage({ type: 'choosePdfImportFolder' });
                if (result && result.error) throw new Error(result.error);
                if (result && result.path) {
                    selectedFolderPath = result.path;
                    folderPathLabel.textContent = result.path;
                    folderPathLabel.title = result.path;
                    statusLine.textContent = 'Mappe valgt.';
                } else {
                    statusLine.textContent = 'Ingen mappe valgt.';
                }
                updateImportButton();
            } catch (error) {
                statusLine.textContent = String(error.message || error);
            } finally {
                chooseFolderButton.disabled = false;
            }
        });

        importButton.addEventListener('click', async function() {
            if (!selectedFolderId || !selectedFolderPath) return;
            importButton.disabled = true;
            chooseFolderButton.disabled = true;
            recursiveCheckbox.disabled = true;
            statusLine.textContent = recursiveCheckbox.checked
                ? 'Søker gjennom mappen og alle undermapper…'
                : 'Søker i den valgte mappen…';
            try {
                const result = await sendMessage({
                    type: 'importPdfFolder',
                    folderId: selectedFolderId,
                    folderPath: selectedFolderPath,
                    recursiveFolders: recursiveCheckbox.checked,
                });
                if (result && result.error) throw new Error(result.error);
                statusLine.textContent = result.message || ('Importerte ' + (result.count || 0) + ' PDF-filer.');
                importButton.textContent = 'Ferdig';
                importButton.disabled = true;
            } catch (error) {
                statusLine.textContent = String(error.message || error);
                updateImportButton();
            } finally {
                chooseFolderButton.disabled = false;
                recursiveCheckbox.disabled = false;
            }
        });

        recursiveCheckbox.addEventListener('change', updateImportButton);
        statusLine.textContent = 'Laster notatbøker…';
        sendMessage({ type: 'getPdfImportFolders' }).then(function(result) {
            if (result && result.error) throw new Error(result.error);
            folders = result.folders || [];
            folders.filter(function(folder) { return !folder.parent_id; }).forEach(function(folder) { expanded.add(folder.id); });
            renderFolders();
            statusLine.textContent = '';
        }).catch(function(error) {
            statusLine.textContent = String(error.message || error);
        });
    }

    async function openPdfDeleteDialog() {
        if (document.querySelector('.pdfImportOverlay')) return;
        const overlay = document.createElement('div');
        overlay.className = 'pdfImportOverlay';
        const dialog = document.createElement('div');
        dialog.className = 'pdfImportDialog pdfReplaceDialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        const title = document.createElement('h3');
        title.className = 'pdfImportTitle';
        title.textContent = 'Slett PDF';
        const warning = document.createElement('div');
        warning.textContent = 'ADVARSEL: Denne menyen sletter PDF-filene permanent fra PC-en og fjerner tilhørende lenker fra Markdown-notatet.';
        warning.style.cssText = 'color:#c62828;font-weight:700;margin:0 0 12px;line-height:1.4;';
        const listTitle = document.createElement('h4');
        listTitle.className = 'pdfImportColumnTitle';
        listTitle.textContent = 'PDF-lenker i nåværende notat';
        const list = document.createElement('div');
        list.className = 'pdfImportList pdfReplaceList';
        const statusLine = document.createElement('div');
        statusLine.className = 'pdfImportStatus';
        const actions = document.createElement('div');
        actions.className = 'pdfImportActions';
        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Slett';
        deleteButton.disabled = true;
        deleteButton.style.cssText = 'color:#fff;background:linear-gradient(135deg,#f05a28,#c91f35);border-color:#bd3a2c;';
        const cancelButton = document.createElement('button');
        cancelButton.textContent = 'Avbryt';
        actions.append(deleteButton, cancelButton);
        dialog.append(title, warning, listTitle, list, statusLine, actions);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        const noteId = currentNoteId;
        let files = [];
        let anchorIndex = -1;
        const selectedKeys = new Set();
        const close = function() { overlay.remove(); };
        cancelButton.addEventListener('click', close);
        overlay.addEventListener('click', function(event) { if (event.target === overlay) close(); });

        function updateSelectionStatus() {
            const count = selectedKeys.size;
            deleteButton.disabled = count === 0;
            statusLine.textContent = count
                ? count + ' PDF-fil(er) valgt. Klikk for enkeltvalg, eller hold SHIFT og klikk for å velge et sammenhengende område.'
                : (files.length ? 'Klikk på en PDF for å velge den. Hold SHIFT og klikk på siste PDF for å velge et område.' : 'Ingen PDF-lenker funnet.');
        }

        function renderDeletePdfList() {
            list.replaceChildren();
            if (!files.length) {
                const empty = document.createElement('div');
                empty.className = 'pdfImportEmpty';
                empty.textContent = 'Ingen PDF-lenker funnet i dette notatet.';
                list.appendChild(empty);
                deleteButton.disabled = true;
                return;
            }
            files.forEach(function(file, index) {
                const row = document.createElement('div');
                const selected = selectedKeys.has(file.storageKey);
                row.className = 'pdfImportRow' + (selected ? ' selected' : '');
                row.style.cssText = 'display:flex;align-items:center;gap:9px;cursor:pointer;user-select:none;';
                row.setAttribute('role', 'checkbox');
                row.setAttribute('aria-checked', selected ? 'true' : 'false');
                row.tabIndex = 0;
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = selected;
                checkbox.tabIndex = -1;
                checkbox.style.pointerEvents = 'none';
                const name = document.createElement('span');
                name.textContent = file.name || 'PDF';
                name.style.flex = '1';
                const state = document.createElement('span');
                state.style.opacity = '.7';
                state.textContent = file.exists === false ? 'mangler' : (file.sizeMB ? file.sizeMB + ' MB' : (file.storageKey && file.storageKey.indexOf('joplin-resource:') === 0 ? 'Joplin' : ''));
                row.title = (file.path || file.name || 'PDF') + ' — klikk for å velge; SHIFT+klikk for områdevalg';
                row.append(checkbox, name, state);
                function selectRow(shiftKey) {
                    if (shiftKey && anchorIndex >= 0) {
                        const first = Math.min(anchorIndex, index);
                        const last = Math.max(anchorIndex, index);
                        selectedKeys.clear();
                        for (let i = first; i <= last; i++) selectedKeys.add(files[i].storageKey);
                    } else {
                        if (selectedKeys.has(file.storageKey)) selectedKeys.delete(file.storageKey);
                        else selectedKeys.add(file.storageKey);
                        anchorIndex = index;
                    }
                    renderDeletePdfList();
                    updateSelectionStatus();
                }
                row.addEventListener('click', function(event) { selectRow(!!event.shiftKey); });
                row.addEventListener('keydown', function(event) {
                    if (event.key === ' ' || event.key === 'Enter') {
                        event.preventDefault();
                        selectRow(!!event.shiftKey);
                    }
                });
                list.appendChild(row);
            });
            updateSelectionStatus();
        }

        deleteButton.addEventListener('click', async function() {
            if (!selectedKeys.size || !noteId) return;
            const selectedCount = selectedKeys.size;
            if (!window.confirm('Er du sikker på at du vil slette ' + selectedCount + ' PDF-fil(er) permanent fra PC-en og fjerne lenkene fra notatet?')) return;
            deleteButton.disabled = true;
            cancelButton.disabled = true;
            statusLine.textContent = 'Sletter PDF-filer og oppdaterer notatet. Vinduet holdes åpent til prosesseringen er ferdig…';
            statusLine.style.cssText = 'font-weight:600;color:var(--joplin-color);min-height:28px;';
            deleteButton.textContent = 'Sletter…';
            try {
                const result = await sendMessage({ type: 'deletePdfLinks', noteId: noteId, storageKeys: Array.from(selectedKeys) });
                if (result && result.error) throw new Error(result.error);
                if (!result || result.type !== 'pdfLinksDeletionCompleted' || !result.success) {
                    throw new Error('Slettingen ble ikke fullført. Kontroller at notatet fortsatt er valgt, og prøv igjen.');
                }
                // Oppdater dropdownen fra hurtigbufferen backend nettopp filtrerte.
                // Ikke kall getPdfList her: den kan kontrollere alle filene på nytt.
                if (result && result.pdfList) {
                    await refreshPdfList({ noteId: noteId, response: result.pdfList });
                }
                statusLine.textContent = 'Ferdig. ' + ((result && result.removedLinks) || selectedCount) + ' PDF-fil(er) er slettet og lenkene er fjernet fra notatet.';
                deleteButton.textContent = 'Ferdig';
                close();
            } catch (error) {
                statusLine.textContent = 'Slettingen ble avbrutt eller feilet: ' + String(error && error.message || error);
                deleteButton.textContent = 'Slett';
                deleteButton.disabled = selectedKeys.size === 0;
                cancelButton.disabled = false;
            }
        });

        statusLine.textContent = 'Laster PDF-lenkene fra valgt notat…';
        try {
            if (!noteId) throw new Error('Ingen aktivt notat. Velg et notat med PDF-lenker først.');
            const result = await sendMessage({ type: 'getPdfLinksForReplacement', noteId: noteId });
            if (result && result.error) throw new Error(result.error);
            if (!result || result.type !== 'pdfLinksForReplacement') throw new Error('Kunne ikke hente PDF-lenkene.');
            files = result.files || [];
            renderDeletePdfList();
        } catch (error) { statusLine.textContent = String(error && error.message || error); }
    }


    async function openPdfReplaceDialog() {
        if (document.querySelector('.pdfImportOverlay')) return;
        const overlay = document.createElement('div');
        overlay.className = 'pdfImportOverlay';
        const dialog = document.createElement('div');
        dialog.className = 'pdfImportDialog pdfReplaceDialog';
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        const title = document.createElement('h3');
        title.className = 'pdfImportTitle';
        title.textContent = 'Bytt PDF';
        const listTitle = document.createElement('h4');
        listTitle.className = 'pdfImportColumnTitle';
        listTitle.textContent = 'PDF-lenker i nåværende notat';
        const list = document.createElement('div');
        list.className = 'pdfImportList pdfReplaceList';
        const statusLine = document.createElement('div');
        statusLine.className = 'pdfImportStatus';
        const actions = document.createElement('div');
        actions.className = 'pdfImportActions';
        const replaceButton = document.createElement('button');
        replaceButton.className = 'pdfReplaceAction';
        replaceButton.textContent = 'Bytt';
        replaceButton.disabled = true;
        const cancelButton = document.createElement('button');
        cancelButton.textContent = 'Avbryt';
        actions.append(replaceButton, cancelButton);
        dialog.append(title, listTitle, list, statusLine, actions);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);

        let selectedFile = null;
        let files = [];
        const noteId = currentNoteId;
        const close = function() { overlay.remove(); };
        cancelButton.addEventListener('click', close);
        overlay.addEventListener('click', function(event) {
            if (event.target === overlay) close();
        });

        function renderList() {
            list.replaceChildren();
            if (!files.length) {
                const empty = document.createElement('div');
                empty.className = 'pdfImportEmpty';
                empty.textContent = 'Fant ingen PDF-lenker i dette notatet.';
                list.appendChild(empty);
                replaceButton.disabled = true;
                return;
            }
            files.forEach(function(file) {
                const row = document.createElement('button');
                row.type = 'button';
                row.className = 'pdfImportRow' + (selectedFile && selectedFile.storageKey === file.storageKey ? ' selected' : '');
                const label = document.createElement('span');
                label.textContent = '▤  ' + (file.name || 'PDF');
                const state = document.createElement('span');
                state.style.marginLeft = 'auto';
                state.style.opacity = '.7';
                state.textContent = file.exists ? (file.sizeMB ? file.sizeMB + ' MB' : '') : 'mangler';
                row.append(label, state);
                row.title = file.path || file.name || 'PDF';
                row.addEventListener('click', function() {
                    selectedFile = file;
                    renderList();
                    replaceButton.disabled = false;
                });
                list.appendChild(row);
            });
        }

        replaceButton.addEventListener('click', async function() {
            if (!selectedFile || !noteId) return;
            replaceButton.disabled = true;
            cancelButton.disabled = true;
            statusLine.textContent = 'Velg den nye PDF-filen…';
            try {
                const result = await sendMessage({
                    type: 'replacePdfLink',
                    noteId: noteId,
                    storageKey: selectedFile.storageKey,
                });
                if (result && result.error) throw new Error(result.error);
                if (result && result.cancelled) {
                    statusLine.textContent = 'Byttet ble avbrutt.';
                    replaceButton.disabled = false;
                    cancelButton.disabled = false;
                    return;
                }
                if (!result || result.type !== 'pdfLinkReplaced' || !result.path) {
                    throw new Error('PDF-lenken ble ikke byttet.');
                }
                close();
                await refreshPdfList({ noteId: noteId });
                const matchingOption = Array.from(pdfSelect.options).find(function(option) {
                    return normalizePdfPath(option.dataset.path || '') === normalizePdfPath(result.path);
                });
                if (matchingOption && !matchingOption.disabled) {
                    pdfSelect.value = matchingOption.value;
                    await openSelectedPdf();
                } else {
                    setStatus('PDF-lenken er byttet. Velg den nye PDF-en fra listen.');
                }
            } catch (error) {
                statusLine.textContent = String(error && error.message || error);
                replaceButton.disabled = false;
                cancelButton.disabled = false;
            }
        });

        statusLine.textContent = 'Laster PDF-lenkene…';
        try {
            if (!noteId) throw new Error('Ingen aktivt notat. Velg et notat med PDF-lenker først.');
            const result = await sendMessage({ type: 'getPdfLinksForReplacement', noteId: noteId });
            if (result && result.error) throw new Error(result.error);
            if (!result || result.type !== 'pdfLinksForReplacement') throw new Error('Kunne ikke hente PDF-lenkene.');
            files = result.files || [];
            renderList();
            statusLine.textContent = files.length ? 'Velg PDF-lenken som skal erstattes.' : 'Ingen PDF-lenker funnet.';
        } catch (error) {
            statusLine.textContent = String(error && error.message || error);
        }
    }

    function showDeleteCommentConfirmation(messageText) {
        return new Promise(function(resolve) {
            const overlay = document.createElement('div');
            overlay.className = 'pdfCommentConfirmOverlay';
            overlay.setAttribute('role', 'presentation');

            const dialog = document.createElement('div');
            dialog.className = 'pdfCommentConfirmDialog';
            dialog.setAttribute('role', 'dialog');
            dialog.setAttribute('aria-modal', 'true');
            dialog.setAttribute('aria-labelledby', 'pdfCommentConfirmTitle');

            const title = document.createElement('h2');
            title.className = 'pdfCommentConfirmTitle';
            title.id = 'pdfCommentConfirmTitle';
            title.textContent = 'Slett kommentar';

            const message = document.createElement('p');
            message.className = 'pdfCommentConfirmMessage';
            message.textContent = messageText || 'Vil du slette denne kommentaren?';

            const actions = document.createElement('div');
            actions.className = 'pdfCommentConfirmActions';

            const noButton = document.createElement('button');
            noButton.type = 'button';
            noButton.textContent = 'Nei';

            const yesButton = document.createElement('button');
            yesButton.type = 'button';
            yesButton.className = 'pdfCommentConfirmYes';
            yesButton.textContent = 'Ja';

            let completed = false;
            function finish(result) {
                if (completed) return;
                completed = true;
                document.removeEventListener('keydown', onKeyDown, true);
                overlay.remove();
                resolve(result);
            }

            function onKeyDown(event) {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    finish(false);
                } else if (event.key === 'Enter') {
                    event.preventDefault();
                    event.stopPropagation();
                    finish(document.activeElement === yesButton);
                }
            }

            noButton.addEventListener('click', function() { finish(false); });
            yesButton.addEventListener('click', function() { finish(true); });
            overlay.addEventListener('click', function(event) {
                if (event.target === overlay) finish(false);
            });
            document.addEventListener('keydown', onKeyDown, true);

            actions.append(noButton, yesButton);
            dialog.append(title, message, actions);
            overlay.appendChild(dialog);
            document.body.appendChild(overlay);
            yesButton.focus();
        });
    }

    async function deleteComment() {
        if (selectedDiagramId && selectedDiagramDocumentId && selectedDiagramNoteId) {
            const confirmedDiagram = await showDeleteCommentConfirmation('Vil du slette det valgte diagrammet fra Markdown-notatet?');
            if (!confirmedDiagram) return;
            deleteCommentButton.disabled = true;
            try {
                const response = await sendMessage({ type: 'deleteDiagram', id: selectedDiagramId, documentId: selectedDiagramDocumentId, noteId: selectedDiagramNoteId });
                if (response && response.error) throw new Error(response.error);
                diagramAreas = diagramAreas.filter(function(item) { return item.id !== selectedDiagramId; });
                selectedDiagramId = null; selectedDiagramDocumentId = null; selectedDiagramNoteId = null;
                renderAnnotations();
                setStatus('Diagrammet er slettet.');
            } catch (error) {
                setStatus('Feil ved sletting av diagram: ' + String(error));
            } finally { updateDeleteCommentButton(); }
            return;
        }
        const selectedLink = selectedAreaLinkId && areaLinks.find(function(item) { return item.id === selectedAreaLinkId; });
        if (selectedLink) {
            const confirmedLink = await showDeleteCommentConfirmation('Vil du slette begge områdene i dette lenkeparet?');
            if (!confirmedLink) return;
            const previousLinks = areaLinks.slice();
            deleteCommentButton.disabled = true;
            try {
                areaLinks = areaLinks.filter(function(item) { return item.id !== selectedLink.id; });
                await saveAreaLinks();
                selectedAreaLinkId = null;
                setLinkMode(false);
                renderAnnotations();
                updateDeleteCommentButton();
                setStatus('Lenkeparet er slettet.');
            } catch (error) {
                areaLinks = previousLinks;
                renderAnnotations();
                updateDeleteCommentButton();
                setStatus('Feil ved sletting av lenkeparet: ' + String(error));
            }
            return;
        }
        const annotation = getAnnotationForDelete();
        if (!annotation) return;
        const confirmed = await showDeleteCommentConfirmation();
        if (!confirmed) return;

        deleteCommentButton.disabled = true;
        saveCommentButton.disabled = true;

        const previousAnnotations = annotations.slice();

        try {
            annotations = annotations.filter(function(item) {
                return item.id !== annotation.id;
            });

            setStatus('Sletter kommentar ...');

            // Sletting registreres eksplisitt med ID. Et tomt eller ufullstendig
            // visningsgrunnlag får aldri lov til å slette Markdown-kommentarer.
            await persistAnnotations([String(annotation.id)]);

            selectedAnnotationId = null;
            hoveredAnnotationId = null;

            closeCommentEditor();

            renderAnnotations();
            updateCommentNavigation();

            setStatus('Kommentaren er slettet.');

        } catch (error) {
            annotations = previousAnnotations;

            renderAnnotations();
            updateCommentNavigation();

            setStatus(
                'Feil ved sletting av kommentar: ' + String(error)
            );

            console.error(error);

        } finally {
            updateDeleteCommentButton();
            saveCommentButton.disabled = false;
        }
    }

    // ---------------------------------------------------------
    // Avbryt redigering
    // ---------------------------------------------------------

    function cancelComment() {
        if (pendingAnnotation) {
            closeCommentEditor();
            selectedAnnotationId = null;
            renderAnnotations();
            updateCommentNavigation();

            setStatus('Ny kommentar ble avbrutt.');
            return;
        }

        const annotation = getSelectedAnnotation();

        if (annotation && originalAnnotation) {
            annotation.x = originalAnnotation.x;
            annotation.y = originalAnnotation.y;
            annotation.width = originalAnnotation.width;
            annotation.height = originalAnnotation.height;
            annotation.text = originalAnnotation.text;
        }

        closeCommentEditor();

        selectedAnnotationId = null;

        renderAnnotations();
        updateCommentNavigation();

        setStatus('Redigeringen ble avbrutt.');
    }

    // ---------------------------------------------------------
    // Hendelser
    // ---------------------------------------------------------

        // Enter i sidetallfeltet.
    pageNumberInput.addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            navigateToPageNumber();
            pageNumberInput.blur();
        }
    });

    // Enter i kommentarnummerfeltet.
    commentNumberInput.addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            navigateToCommentNumber();
            commentNumberInput.blur();
        }
    });
    
    // Oppdater listen når brukeren faktisk velger en PDF. Hover gjør ingenting.
    pdfSelect.addEventListener('change', handlePdfSelectionChange);

    prevPageButton.addEventListener('click', function() {
        changePage(-1);
    });

    nextPageButton.addEventListener('click', function() {
        changePage(1);
    });

    prevCommentButton.addEventListener('click', function() {
        navigateComment(-1);
    });

    nextCommentButton.addEventListener('click', function() {
        navigateComment(1);
    });

    zoomOutButton.addEventListener('click', function() {
        changeZoom(-0.15);
    });

    zoomInButton.addEventListener('click', function() {
        changeZoom(0.15);
    });

    fitWidthButton.addEventListener('click', fitToWidth);

    pdfSearchButton.addEventListener('click', function() {
        if (pdfSearchButton.disabled || !pdfSearchIndex.length) return;
        pdfSearchPanel.classList.remove('hidden');
        pdfSearchInput.focus();
        pdfSearchInput.select();
    });

    pdfSearchInput.addEventListener('input', function() {
        findPdfSearchMatches(pdfSearchInput.value);
    });

    pdfSearchInput.addEventListener('keydown', function(event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            showPdfSearchMatch(pdfSearchCurrentIndex + (event.shiftKey ? -1 : 1));
        } else if (event.key === 'Escape') {
            event.preventDefault();
            pdfSearchPanel.classList.add('hidden');
            pdfSearchButton.focus();
        }
    });

    pdfSearchPrevButton.addEventListener('click', function() {
        showPdfSearchMatch(pdfSearchCurrentIndex - 1);
    });

    pdfSearchNextButton.addEventListener('click', function() {
        showPdfSearchMatch(pdfSearchCurrentIndex + 1);
    });

    pdfSearchCloseButton.addEventListener('click', function() {
        pdfSearchPanel.classList.add('hidden');
        clearPdfSearchHighlights();
        pdfSearchButton.focus();
    });

    document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape' && !pdfSearchPanel.classList.contains('hidden')) {
            pdfSearchPanel.classList.add('hidden');
            clearPdfSearchHighlights();
        }
    });

    addCommentButton.addEventListener('click', function() {
        if (!pdfDocument) {
            return;
        }

        setDrawingMode(!drawingMode);
    });

    getPdfTextButton.addEventListener('click', function() {
        if (!pdfDocument) {
            return;
        }

        setTextSelectionMode(!textSelectionMode);
    });

    ocrLanguageButton.addEventListener('click', function(event) {
        event.stopPropagation();
        ocrLanguageMenu.classList.toggle('hidden');
    });

    document.addEventListener('click', function(event) {
        if (!event.target.closest || !event.target.closest('#ocrLanguageControl')) {
            ocrLanguageMenu.classList.add('hidden');
        }
    });

    pasteFormulaButton.addEventListener('click', async function() {
        if (!pdfDocument) return;
        if (mathMode) {
            pendingClipboardLatex = '';
            setMathMode(false);
            return;
        }
        setStatus('Brukes kun for forhåndskopierte formler.');
        let latex = '';
        try {
            if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
                latex = String(await navigator.clipboard.readText() || '').trim();
            }
        } catch (error) {
            setStatus('Kunne ikke lese utklippstavlen. Kontroller tillatelsen for utklippstavle.');
            return;
        }
        if (!latex) {
            pendingClipboardLatex = '';
            setStatus('Utklippstavlen er tom. Ingen formel ble lagt inn.');
            return;
        }
        pendingClipboardLatex = latex;
        setMathMode(true);
        setStatus('Brukes kun for forhåndskopierte formler. Dra over området der den forhåndskopierte LaTeX-formelen skal plasseres.');
    });


    function setDiagramDrawingMode(enabled) {
        if (enabled && linkMode) setLinkMode(false);
        if (enabled && crossLinkMode) setCrossLinkMode(false);
        if (enabled && drawingMode) setDrawingMode(false);
        if (enabled && textSelectionMode) setTextSelectionMode(false);
        if (enabled && mathMode) setMathMode(false);
        diagramDrawingMode = !!enabled;
        if (diagramDrawingMode) {
            clearSelectedAnnotation(true);
            pageViews.forEach(function(view) { view.wrapper.classList.toggle('drawing', true); });
            diagramButton.classList.add('active');
            setStatus('Dra ut et rektangel i PDF-en for å plassere diagrammet.');
        } else {
            pageViews.forEach(function(view) { view.wrapper.classList.toggle('drawing', drawingMode || (linkMode && !linkEditId)); });
            if (diagramButton) diagramButton.classList.remove('active');
        }
    }

    window.PDFKDiagramAreaSaved = function(area, id) {
        if (!area || !id) return;
        diagramAreas = diagramAreas.filter(function(item) { return item.id !== id; });
        diagramAreas.push({ id: id, page: area.page, x: area.x, y: area.y, width: area.width, height: area.height });
        renderAnnotations();
    };

    if (diagramButton) {
        diagramButton.addEventListener('click', function() {
            if (!pdfDocument || !window.PDFKDiagramEditor) return;
            setDiagramDrawingMode(!diagramDrawingMode);
        });
    }

    loadSavedOcrLanguage();

    saveCommentButton.addEventListener('click', saveComment);
    cancelCommentButton.addEventListener('click', cancelComment);
    deleteCommentButton.addEventListener('click', deleteComment);
    if (importPdfsButton) importPdfsButton.addEventListener('click', openPdfImportDialog);
    if (switchPdfButton) switchPdfButton.addEventListener('click', openPdfReplaceDialog);
    if (deletePdfButton) deletePdfButton.addEventListener('click', openPdfDeleteDialog);

    // Logitech Options+ kan oversette sidehjulet til ArrowLeft/ArrowRight.
    // Bruk disse tastene som horisontal rulling bare når pekeren er over PDF-viseren.
    // Vanlig vertikal musehjulrulling håndteres separat nedenfor.
    let lastPointerPosition = null;

    window.addEventListener('pointermove', function(event) {
        lastPointerPosition = { x: event.clientX, y: event.clientY };
    }, { passive: true });

    window.addEventListener('keydown', function(event) {
        if (!pdfDocument || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
            return;
        }

        // Ikke stjel piltaster fra tekstfelt, søkefelt eller redigerbare elementer.
        const target = event.target;
        if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ''))) {
            return;
        }

        if (!lastPointerPosition) return;
        const rect = viewerContainer.getBoundingClientRect();
        const pointerOverViewer = lastPointerPosition.x >= rect.left &&
            lastPointerPosition.x <= rect.right &&
            lastPointerPosition.y >= rect.top &&
            lastPointerPosition.y <= rect.bottom;
        if (!pointerOverViewer) return;

        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const maxScrollLeft = Math.max(0, viewerContainer.scrollWidth - viewerContainer.clientWidth);
        const nextScrollLeft = Math.max(0, Math.min(maxScrollLeft, viewerContainer.scrollLeft + direction * 60));
        if (nextScrollLeft === viewerContainer.scrollLeft) return;

        event.preventDefault();
        event.stopPropagation();
        viewerContainer.scrollLeft = nextScrollLeft;
    }, true);

    // Musehjul: Ctrl + vertikalt hjul zoomer. Et fysisk horisontalt vippehjul
    // sender normalt deltaX; håndter bare denne aksen og la vanlig deltaY være
    // nettleserens native vertikale rulling. Shift-oversetting brukes ikke her.
    viewerContainer.addEventListener('wheel', function(event) {
        if (!pdfDocument) {
            return;
        }

        if (event.ctrlKey) {
            event.preventDefault();

            pendingWheelZoom += event.deltaY < 0
                ? 0.10
                : -0.10;

            if (zoomWheelTimer) {
                clearTimeout(zoomWheelTimer);
            }

            zoomWheelTimer = setTimeout(function() {
                const amount = pendingWheelZoom;
                pendingWheelZoom = 0;
                zoomWheelTimer = null;

                if (amount !== 0) {
                    changeZoom(amount);
                }
            }, 120);

            return;
        }

        // Les deltaMode før deltaX: nettlesere kan variere enheten ut fra
        // om deltaMode er lest. deltaX er standardaksen for fysisk vippehjul.
        const deltaMode = event.deltaMode;
        let horizontalDelta = Number(event.deltaX) || 0;
        if (horizontalDelta === 0 && typeof event.wheelDeltaX === 'number') {
            horizontalDelta = -event.wheelDeltaX;
        }

        if (horizontalDelta === 0) {
            return; // Ikke grip inn i vanlig vertikal rulling eller Shift+hjul.
        }

        // Ta hensyn til deltaMode for å unngå svært små eller store hopp.
        if (deltaMode === 1) {
            horizontalDelta *= 40; // linjer -> omtrentlige CSS-piksler
        } else if (deltaMode === 2) {
            horizontalDelta *= Math.max(1, viewerContainer.clientWidth);
        }

        const maxScrollLeft = Math.max(
            0,
            viewerContainer.scrollWidth - viewerContainer.clientWidth
        );
        const nextScrollLeft = Math.max(
            0,
            Math.min(maxScrollLeft, viewerContainer.scrollLeft + horizontalDelta)
        );

        // Ikke stopp hendelsen hvis viseren ikke kan rulle horisontalt.
        if (nextScrollLeft !== viewerContainer.scrollLeft) {
            event.preventDefault();
            viewerContainer.scrollLeft = nextScrollLeft;
        }

    }, { passive: false, capture: true });

    // Klikk på bakgrunnen til et kommentarlag lukker valgt kommentar.
    pagesContainer.addEventListener('click', function(event) {
        if (
            event.target.classList &&
            event.target.classList.contains('annotationLayer')
        ) {
            selectedAnnotationId = null;
            closeCommentEditor();
            renderAnnotations();
            updateCommentNavigation();
        }
    });

    createPdfLinkButton.addEventListener('click', function() {
        setLinkMode(!linkMode);
    });
    crossPdfLinkButton.addEventListener('click', function() {
        if (crossLinkMode) {
            sendMessage({ type:'cancelCrossPdfLink' }).catch(function() {});
            setCrossLinkMode(false);
        } else {
            setCrossLinkMode(true, 0);
        }
    });
    backPdfLinkButton.addEventListener('click', function() { navigatePdfHistory(-1); });
    forwardPdfLinkButton.addEventListener('click', function() { navigatePdfHistory(1); });

    // ---------------------------------------------------------
    // Naviger til kommentar via stabil annotasjons-ID
    // ---------------------------------------------------------

    async function navigateToAnnotationId(annotationId) {
        if (!pdfDocument) {
            setStatus('PDF-filen er ikke åpnet.');
            return;
        }

        const annotation = annotations.find(function(item) {
            return item.id === annotationId;
        });

        if (!annotation) {
            setStatus('Fant ikke kommentaren i den åpne PDF-filen.');
            return;
        }

        closeCommentEditor();
        setStatus('Navigerer til kommentar på side ' + annotation.page + ' ...');

        try {
            const existingView = getPageView(annotation.page);

            if (!existingView || !existingView.rendered) {
                await renderAllPages(annotation.page, 12);
            }

            const view = getPageView(annotation.page);

            if (!view || !view.rendered) {
                throw new Error('Kunne ikke klargjøre PDF-siden.');
            }

            selectAnnotation(annotation, false, false);
            scrollToAnnotation(annotation);
            updateCommentNavigation();
            setStatus('Viser kommentar på side ' + annotation.page + '.');

        } catch (error) {
            setStatus('Feil ved navigering til kommentar: ' + String(error));
        }
    }

    // ---------------------------------------------------------
    // Meldinger fra plugin
    // ---------------------------------------------------------

    if (
        window.webviewApi &&
        typeof window.webviewApi.onMessage === 'function'
    ) {

        window.webviewApi.onMessage(function(message) {
            console.info(
                'PDFKommentar: Mottok melding:',
                message
            );

            const actualMessage =
                message && message.message
                    ? message.message
                    : message;

            if (actualMessage && actualMessage.type === 'selectDiagram') {
                selectedDiagramId = String(actualMessage.id || '');
                selectedDiagramDocumentId = String(actualMessage.documentId || '');
                selectedDiagramNoteId = String(actualMessage.noteId || '');
                selectedAnnotationId = null; hoveredAnnotationId = null;
                selectedAreaLinkId = null;

                // Velg og vis diagramområdet i PDF-visningen når diagrammet
                // aktiveres fra Markdown-panelet.
                const selectedArea = diagramAreas.find(function(area) {
                    return String(area.id) === selectedDiagramId;
                });
                if (selectedArea) {
                    const areaPageView = getPageView(selectedArea.page);
                    const targetBox = areaPageView && areaPageView.layer
                        ? Array.from(areaPageView.layer.querySelectorAll('.diagramAreaBox')).find(function(box) {
                            return String(box.dataset.diagramId || '') === selectedDiagramId;
                        })
                        : null;
                    if (targetBox) {
                        areaPageView.layer.querySelectorAll('.diagramAreaBox.selected').forEach(function(box) {
                            box.classList.remove('selected');
                        });
                        targetBox.classList.add('selected');
                        scrollElementIntoViewer(targetBox, 'center');
                    }
                }

                updateDeleteCommentButton();
                setStatus(selectedDiagramId ? 'Diagram valgt i Markdown. «Slett kommentar» sletter dette diagrammet.' : '');
                return;
            }

            if (actualMessage && actualMessage.type === 'openDiagramEditor') {
                if (window.PDFKDiagramEditor) window.PDFKDiagramEditor.open(actualMessage);
                else setStatus('Diagrameditoren er ikke lastet.');
                return;
            }

            if (
                actualMessage &&
                actualMessage.type === 'setLocale' &&
                typeof window.PDFKOMMENTAR_SET_LOCALE === 'function'
            ) {
                window.PDFKOMMENTAR_SET_LOCALE(actualMessage.locale || 'auto');
            }

            if (
                actualMessage &&
                actualMessage.type === 'refresh'
            ) {
                setStatus('Oppdaterer PDF-listen ...');

                refreshPdfList();
            }

            if (
                actualMessage &&
                actualMessage.type === 'refreshPdfList'
            ) {
                const incomingNoteId = actualMessage.noteId || null;
                if (incomingNoteId && incomingNoteId !== currentNoteId) {
                    pdfOpenGeneration++;
                    cancelPdfOpenAndClearDocument();
                }
                refreshPdfList({ noteId: incomingNoteId });
            }

            if (
                actualMessage &&
                actualMessage.type === 'navigateToAnnotation'
            ) {
                (async function() {
                    try {
                        const targetPath = String(actualMessage.filePath || '');
                        const annotationId = String(actualMessage.annotationId || '');

                        if (!targetPath || !annotationId) {
                            throw new Error('Ugyldig navigasjonsforespørsel.');
                        }

                        // Oppdater listen fra gjeldende notat før vi finner filen.
                        await refreshPdfList({ autoOpenFirst: false });

                        const option = Array.from(pdfSelect.options).find(function(item) {
                            return normalizePdfPath(item.dataset.path) ===
                                normalizePdfPath(targetPath);
                        });

                        if (!option || option.disabled) {
                            throw new Error('PDF-filen er ikke lenger lenket eller tilgjengelig i det valgte notatet.');
                        }

                        if (
                            !pdfDocument ||
                            normalizePdfPath(loadedPdfPath) !== normalizePdfPath(targetPath)
                        ) {
                            pdfSelect.value = option.value;
                            await openSelectedPdf();
                        }

                        if (
                            !pdfDocument ||
                            normalizePdfPath(loadedPdfPath) !== normalizePdfPath(targetPath)
                        ) {
                            throw new Error('PDF-filen ble ikke åpnet.');
                        }

                        await navigateToAnnotationId(annotationId);

                        if (actualMessage.editMode) {
                            const annotationToEdit = annotations.find(function(item) {
                                return String(item.id) === annotationId;
                            });
                            if (!annotationToEdit) {
                                throw new Error('Fant ikke kommentaren som skal redigeres.');
                            }
                            openCommentEditor(annotationToEdit, false, true);
                            setStatus('Redigerer kommentar. Endringene lagres i Markdown-notatet når du trykker «Lagre endringer».');
                        }

                    } catch (error) {
                        setStatus('Kunne ikke åpne kommentaren: ' + String(error));
                        console.error(
                            'PDFKommentar: Navigering fra Markdown feilet:',
                            error
                        );
                    }
                })();
            }
        });

    }

    // ---------------------------------------------------------
    // Oppstart
    // ---------------------------------------------------------

    setControlsEnabled(false);
    updatePageInfo();
    updateCommentNavigation();

    setStatus('PDFKommentar: PDF-viseren er startet.');
    console.info('PDFKommentar: Oppstart av pdfViewer.js.');

    refreshPdfList();

    console.info(
        'PDFKommentar: PDF-listen er klar. PDF åpnes først når brukeren velger den.'
    );

    // Tesseract initialiseres først når brukeren ber om vanlig tekste-OCR.

})();

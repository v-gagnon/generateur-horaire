/* =========================================================================
Variables d'état
========================================================================= */

/*  Objet cours   : { sigle, nom, groupes }
    Objet groupe  : { nom, professeur, periodes }
    Objet période : { jour, debut, fin, local } (format formulaire)
                    { jour, hDebut, mDebut, hFin, mFin, local } (format reçu de Java) */
let coursesBuffer = [];
let groupCount = 0;

/* Variables de la vue horaires */
// Chaque élément de displayedSchedules : { id, displayNumber, groups, pinned, matchedCurrentFilter }
let displayedSchedules = [];
let currentScheduleIndex = 0;

// Répertoire persistant des horaires épinglés : { id, groups }
let pinnedSchedules = [];

/* État des filtres */
let filterState = {
    nbCoursTotal: null,      // entier ou null
    reglesInclusion: [],     // [{ nombre: 1, cours: ["MAT1000", ...] }]
    coursExclus: []          // ["STT1700", ...]
};
let hasInitializedFilters = false;

// Instances actives des sélecteurs dans le panneau de filtres
let drawerIncludeRules = []; // [{ nombre: number, picker: CoursePicker }]
let drawerExcludePicker = null;

const CLASS_COLORS = [
    '#4A90E2', '#E94A3F', '#F5A623', '#7ED321', '#BD10E0',
    '#50E3C2', '#ffe32d', '#9e71dd', '#f886ff', '#417505'
];

const PIN_SVG = '<svg class="pin-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/></svg>';

/* =========================================================================
Utilitaires
========================================================================= */

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeText(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

// Clé canonique unique (bijective et indépendante de l'ordre) pour identifier un horaire
function computeScheduleId(scheduleGroups) {
    const pairs = scheduleGroups
        .map(g => [g.sigle, g.groupe])
        .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    return JSON.stringify(pairs);
}

function getCourseLabelBySigle(sigle) {
    const found = coursesBuffer.find(c => c.sigle === sigle);
    return found ? `${found.sigle} - ${found.nom}` : sigle;
}

function formatTime(h, m) {
    const minStr = String(m).padStart(2, '0');
    return `${h}:${minStr}`;
}

/* =========================================================================
Formulaire d'ajout de cours
========================================================================= */

function getHourOptions() {
    let options = '';
    for (let i = 8; i <= 22; i++) {
        options += `<option value="${i}">${i}</option>`;
    }
    return options;
}

function addPeriod(btn) {
    const container = btn.parentElement.previousElementSibling;
    const periodDiv = document.createElement('div');
    periodDiv.className = 'period-row';
    periodDiv.innerHTML = `
        <select class="day-select">
            <option value="Lundi">Lundi</option>
            <option value="Mardi">Mardi</option>
            <option value="Mercredi">Mercredi</option>
            <option value="Jeudi">Jeudi</option>
            <option value="Vendredi">Vendredi</option>
        </select>
        <div>
            <select class="start-hour">${getHourOptions()}</select>
            <span>:</span>
            <select class="start-minute">
                <option value="30">30</option>
                <option value="00">00</option>
            </select>
        </div>
        <span> à </span>
        <div>
            <select class="end-hour">${getHourOptions()}</select>
            <span>:</span>
            <select class="end-minute">
                <option value="30">30</option>
                <option value="00">00</option>
            </select>
        </div>
        <input type="text" class="period-local" placeholder="Local (opt.)">
        <button type="button" onclick="this.parentElement.remove()">×</button>
    `;
    container.appendChild(periodDiv);
}

function deleteGroup(btn) {
    if (confirm("Voulez-vous vraiment supprimer ce groupe et tous ses horaires ?")) {
        btn.parentElement.parentElement.parentElement.remove();
    }
}

function addGroup() {
    groupCount++;
    const container = document.getElementById('groupsContainer');

    const groupDiv = document.createElement('div');
    groupDiv.className = 'group-card';
    groupDiv.innerHTML = `
        <div class="group-header" onclick="toggleGroup(this)">
            <span>Groupe #${groupCount}</span>
            <span class="arrow">▲</span>
        </div>
        <div class="group-content visible">
            <div class="group-meta-grid">
                <label class="group-meta-field">
                    <span>Nom du groupe :</span>
                    <input type="text" class="nomGroupe" placeholder="ex: A">
                </label>
                <label class="group-meta-field">
                    <span>Professeur <span class="optional-tag">(optionnel)</span> :</span>
                    <input type="text" class="profGroupe" placeholder="ex: Jean Tremblay">
                </label>
            </div>
            <div class="periods-container"></div>
            <div class="button-group">
                <button type="button" onclick="addPeriod(this)">+ Ajouter une période</button>
                <button type="button" onclick="deleteGroup(this)">- Supprimer groupe</button>
            </div>
        </div>
    `;
    container.appendChild(groupDiv);
}

function toggleGroup(header) {
    const content = header.nextElementSibling;
    content.classList.toggle('visible');
    header.querySelector('.arrow').textContent = content.classList.contains('visible') ? '▲' : '▼';
}

function resetForm() {
    document.getElementById('sigleCours').value = '';
    document.getElementById('nomCours').value = '';
    document.getElementById('groupsContainer').innerHTML = '';
    groupCount = 0;
}

function confirmReset() {
    if (confirm("Voulez-vous vraiment tout réinitialiser ? Cela videra le formulaire, la liste des cours et les horaires épinglés.")) {
        coursesBuffer = [];
        pinnedSchedules = [];
        displayedSchedules = [];
        resetFilterStateToDefault();
        hasInitializedFilters = false;
        resetForm();
        toggleDetails(-1);
        renderList();
    }
}

function validateCourse() {
    const sigle = document.getElementById('sigleCours').value.trim();
    const nom = document.getElementById('nomCours').value.trim();
    if (!sigle || !nom) {
        alert("Le cours doit avoir un nom et un sigle.");
        return false;
    }

    const duplicate = coursesBuffer.some(c => c.sigle.toLowerCase() === sigle.toLowerCase());
    if (duplicate) {
        alert(`Un cours avec le sigle "${sigle}" existe déjà dans la liste.`);
        return false;
    }

    const groups = document.querySelectorAll('.group-card');
    if (groups.length === 0) {
        alert("Le cours doit avoir au moins un groupe.");
        return false;
    }

    const groupNames = new Set();
    for (const groupCard of groups) {
        const nomGroupe = groupCard.querySelector('.nomGroupe').value.trim();
        if (!nomGroupe) {
            alert("Les groupes doivent avoir un nom.");
            return false;
        }
        if (groupNames.has(nomGroupe.toLowerCase())) {
            alert(`Le nom de groupe "${nomGroupe}" est utilisé plus d'une fois pour ce cours.`);
            return false;
        }
        groupNames.add(nomGroupe.toLowerCase());

        const periods = groupCard.querySelectorAll('.period-row');
        if (periods.length === 0) {
            alert(`Le groupe ${nomGroupe} doit avoir au moins une période.`);
            return false;
        }

        for (const row of periods) {
            const hD = parseInt(row.querySelector('.start-hour').value, 10);
            const mD = parseInt(row.querySelector('.start-minute').value, 10);
            const hF = parseInt(row.querySelector('.end-hour').value, 10);
            const mF = parseInt(row.querySelector('.end-minute').value, 10);

            if (hF * 60 + mF <= hD * 60 + mD) {
                alert(`L'heure de fin du groupe ${nomGroupe} doit être plus grande que son heure de début.`);
                return false;
            }
        }
    }

    return true;
}

function submitCourse() {
    if (!validateCourse()) return;

    const sigle = document.getElementById('sigleCours').value.trim();
    const nom = document.getElementById('nomCours').value.trim();

    const groupes = [];
    document.querySelectorAll('.group-card').forEach(groupCard => {
        const nomGroupe = groupCard.querySelector('.nomGroupe').value.trim();
        const professeur = groupCard.querySelector('.profGroupe').value.trim();
        const periodes = [];

        groupCard.querySelectorAll('.period-row').forEach(row => {
            periodes.push({
                jour: row.querySelector('.day-select').value,
                debut: `${row.querySelector('.start-hour').value}:${row.querySelector('.start-minute').value}`,
                fin: `${row.querySelector('.end-hour').value}:${row.querySelector('.end-minute').value}`,
                local: row.querySelector('.period-local').value.trim()
            });
        });

        groupes.push({ nom: nomGroupe, professeur, periodes });
    });

    coursesBuffer.push({ sigle, nom, groupes });

    resetForm();
    renderList();
}

/* =========================================================================
Liste unifiée et détails des cours (Accueil)
========================================================================= */

function renderList() {
    const courseList = document.getElementById('courseList');
    const emptyMsg = document.getElementById('emptyCourseListMsg');
    const countLabel = document.getElementById('courseCountLabel');

    courseList.innerHTML = '';
    countLabel.textContent = `${coursesBuffer.length} cours`;

    if (coursesBuffer.length === 0) {
        emptyMsg.classList.remove('hidden');
        return;
    }
    emptyMsg.classList.add('hidden');

    coursesBuffer.forEach((cours, index) => {
        const li = document.createElement('li');
        li.className = 'course-item';
        li.innerHTML = `
            <div class="course-item-content" onclick="toggleDetails(${index})">
                <strong>${escapeHtml(cours.sigle)}</strong> - ${escapeHtml(cours.nom)}
            </div>
        `;
        courseList.appendChild(li);
    });
}

function formatScheduleForDisplay(groupes) {
    if (!groupes || groupes.length === 0) return "<p>Aucun horaire saisi.</p>";

    return groupes.map(g => {
        const profHtml = (g.professeur && g.professeur.trim() !== '')
            ? `<div class="detail-meta-list"><span><strong>Professeur :</strong> ${escapeHtml(g.professeur)}</span></div>`
            : '';

        const periodsHtml = g.periodes.map(p => {
            const localPart = (p.local && p.local.trim() !== '')
                ? ` <span class="period-local-tag">— Local : ${escapeHtml(p.local)}</span>`
                : '';
            return `<li>${escapeHtml(p.jour)} : ${escapeHtml(p.debut)} à ${escapeHtml(p.fin)}${localPart}</li>`;
        }).join('');

        return `
            <div class="detail-group">
                <strong>Groupe ${escapeHtml(g.nom)} :</strong>
                ${profHtml}
                <ul>${periodsHtml}</ul>
            </div>
        `;
    }).join('');
}

function toggleDetails(index) {
    const details = document.getElementById('detailsContainer');

    if (index === -1 || !coursesBuffer[index]) {
        details.classList.remove('visible');
        details.innerHTML = '';
        return;
    }

    const cours = coursesBuffer[index];

    details.classList.add('visible');
    details.innerHTML = `
        <div class="details-content">
            <h3>${escapeHtml(cours.sigle)} - ${escapeHtml(cours.nom)}</h3>
            ${formatScheduleForDisplay(cours.groupes)}
        </div>
        <div class="button-group">
            <button type="button" onclick="toggleDetails(-1)">Cacher</button>
            <button type="button" onclick="editCourse(${index})">Modifier</button>
            <button type="button" class="btn-danger-outline" onclick="deleteCourse(${index})">Supprimer</button>
        </div>
    `;
}

function deleteCourse(index) {
    const cours = coursesBuffer[index];
    if (!cours) return;
    if (confirm(`Voulez-vous vraiment supprimer le cours ${cours.sigle} ?`)) {
        coursesBuffer.splice(index, 1);
        toggleDetails(-1);
        renderList();
    }
}

function editCourse(index) {
    if (!confirm("Voulez-vous modifier ce cours ? Cela effacera les informations présentement dans le formulaire.")) {
        return;
    }

    toggleDetails(-1);
    const cours = coursesBuffer[index];

    resetForm();
    document.getElementById('sigleCours').value = cours.sigle;
    document.getElementById('nomCours').value = cours.nom;

    cours.groupes.forEach(g => {
        addGroup();
        const lastGroup = document.getElementById('groupsContainer').lastElementChild;
        lastGroup.querySelector('.nomGroupe').value = g.nom || '';
        lastGroup.querySelector('.profGroupe').value = g.professeur || '';

        g.periodes.forEach(p => {
            addPeriod(lastGroup.querySelector('.button-group button'));
            const lastPeriod = lastGroup.querySelector('.periods-container').lastElementChild;

            const [hD, mD] = p.debut.split(':');
            const [hF, mF] = p.fin.split(':');

            lastPeriod.querySelector('.day-select').value = p.jour;
            lastPeriod.querySelector('.start-hour').value = hD;
            lastPeriod.querySelector('.start-minute').value = mD;
            lastPeriod.querySelector('.end-hour').value = hF;
            lastPeriod.querySelector('.end-minute').value = mF;
            lastPeriod.querySelector('.period-local').value = p.local || '';
        });
    });

    coursesBuffer.splice(index, 1);
    renderList();
}

/* =========================================================================
Sauvegarde / Chargement des sessions
========================================================================= */

function normalizeLoadedCourses(rawCourses) {
    return (rawCourses || []).map(c => ({
        sigle: c.sigle,
        nom: c.nom,
        groupes: (c.groupes || []).map(g => {
            const legacyGroupLocal = g.local || '';
            return {
                nom: g.nom,
                professeur: g.professeur || '',
                periodes: (g.periodes || []).map(p => ({
                    jour: p.jour,
                    debut: p.debut,
                    fin: p.fin,
                    local: p.local !== undefined && p.local !== null ? p.local : legacyGroupLocal
                }))
            };
        })
    }));
}

function saveData() {
    if (!window.javaApp) {
        alert("Erreur: Le pont Java n'est pas connecté.");
        return;
    }
    if (coursesBuffer.length === 0) {
        alert("Aucun cours à sauvegarder.");
        return;
    }

    const fileName = prompt("Entrez un nom pour la sauvegarde :");
    if (fileName && fileName.trim() !== "") {
        const payload = {
            version: 2,
            courses: coursesBuffer,
            pinnedSchedules: pinnedSchedules
        };
        window.javaApp.saveSession(JSON.stringify(payload), fileName.trim());
        alert(`La session "${fileName.trim()}" a été sauvegardée.`);
    }
}

function loadData() {
    if (!window.javaApp) {
        alert("Erreur: Le pont Java n'est pas connecté.");
        return;
    }

    const sessionsJson = window.javaApp.getAvailableSessions();
    const sessions = JSON.parse(sessionsJson);

    if (sessions.length === 0) {
        alert("Aucune session sauvegardée n'a été trouvée.");
        return;
    }

    let menuMsg = "Entrez le numéro de la session à charger :\n\n";
    sessions.forEach((sessionName, index) => {
        menuMsg += `${index + 1}. ${sessionName}\n`;
    });

    const choice = prompt(menuMsg);
    if (!choice) return;

    const index = parseInt(choice, 10) - 1;
    if (index >= 0 && index < sessions.length) {
        const fileName = sessions[index];
        const loadedJson = window.javaApp.loadSession(fileName);

        if (loadedJson) {
            const parsed = JSON.parse(loadedJson);
            if (Array.isArray(parsed)) {
                coursesBuffer = normalizeLoadedCourses(parsed);
                pinnedSchedules = [];
            } else {
                coursesBuffer = normalizeLoadedCourses(parsed.courses);
                pinnedSchedules = parsed.pinnedSchedules || [];
            }

            resetFilterStateToDefault();
            hasInitializedFilters = false;
            resetForm();
            toggleDetails(-1);
            renderList();
        }
    } else {
        alert("Sélection invalide.");
    }
}

function manageSaves() {
    if (!window.javaApp) {
        alert("Erreur: Le pont Java n'est pas connecté.");
        return;
    }

    const sessionsJson = window.javaApp.getAvailableSessions();
    const sessions = JSON.parse(sessionsJson);

    let menuMsg = "Entrez le numéro de l'action à effectuer :\n\n";
    menuMsg += "0. Tout supprimer\n";
    sessions.forEach((sessionName, index) => {
        menuMsg += `${index + 1}. Supprimer "${sessionName}"\n`;
    });

    const choice = prompt(menuMsg);
    if (!choice) return;

    const index = parseInt(choice, 10);
    if (index === 0) {
        if (confirm("ATTENTION : Voulez-vous vraiment supprimer toutes vos sauvegardes ? Cette action est irréversible.")) {
            window.javaApp.deleteAllSessions();
            alert("Toutes les sessions ont été supprimées.");
        }
    } else if (index > 0 && index <= sessions.length) {
        const fileName = sessions[index - 1];
        if (confirm(`Voulez-vous vraiment supprimer la session "${fileName}" ?`)) {
            window.javaApp.deleteSession(fileName);
            alert(`La session "${fileName}" a été supprimée.`);
        }
    } else {
        alert("Sélection invalide.");
    }
}

/* =========================================================================
Communication avec Java et réconciliation des pins / filtres
========================================================================= */

function periodKeyFromForm(p) {
    const [hD, mD] = p.debut.split(':').map(n => parseInt(n, 10));
    const [hF, mF] = p.fin.split(':').map(n => parseInt(n, 10));
    return `${p.jour}|${hD}:${mD}-${hF}:${mF}`;
}

function periodKeyFromJava(p) {
    return `${p.jour}|${parseInt(p.hDebut, 10)}:${parseInt(p.mDebut, 10)}-${parseInt(p.hFin, 10)}:${parseInt(p.mFin, 10)}`;
}

function periodsMatch(formPeriods, javaPeriods) {
    if (!formPeriods || !javaPeriods || formPeriods.length !== javaPeriods.length) {
        return false;
    }
    const normForm = formPeriods.map(periodKeyFromForm).sort();
    const normJava = javaPeriods.map(periodKeyFromJava).sort();
    return normForm.every((val, i) => val === normJava[i]);
}

// Supprime les pins devenus invalides après modification des cours et met à jour prof/locaux
function reconcilePinnedSchedulesWithCourses() {
    const validPins = [];

    for (const pin of pinnedSchedules) {
        let allValid = true;
        const updatedGroups = [];

        for (const g of pin.groups) {
            const course = coursesBuffer.find(c => c.sigle === g.sigle);
            const group = course ? course.groupes.find(cg => cg.nom === g.groupe) : null;

            if (!course || !group || !periodsMatch(group.periodes, g.periodes)) {
                allValid = false;
                break;
            }

            const localByKey = new Map();
            group.periodes.forEach(fp => {
                localByKey.set(periodKeyFromForm(fp), fp.local || '');
            });

            const updatedPeriods = g.periodes.map(jp => ({
                ...jp,
                local: localByKey.get(periodKeyFromJava(jp)) || ''
            }));

            updatedGroups.push({
                sigle: course.sigle,
                nom: course.nom,
                groupe: group.nom,
                professeur: group.professeur || '',
                periodes: updatedPeriods
            });
        }

        if (allValid) {
            validPins.push({
                id: computeScheduleId(updatedGroups),
                groups: updatedGroups
            });
        }
    }

    pinnedSchedules = validPins;
}

// Nettoie les sigles qui n'existent plus dans coursesBuffer
function pruneFilterStateWithCourses() {
    const validSigles = new Set(coursesBuffer.map(c => c.sigle));

    filterState.coursExclus = filterState.coursExclus.filter(s => validSigles.has(s));
    filterState.reglesInclusion = filterState.reglesInclusion
        .map(r => {
            const kept = r.cours.filter(s => validSigles.has(s));
            return {
                nombre: Math.min(r.nombre, kept.length),
                cours: kept
            };
        })
        .filter(r => r.cours.length > 0 && r.nombre > 0);

    if (filterState.nbCoursTotal !== null && filterState.nbCoursTotal > coursesBuffer.length) {
        filterState.nbCoursTotal = coursesBuffer.length;
    }
}

function resetFilterStateToDefault() {
    filterState = {
        nbCoursTotal: coursesBuffer.length > 0 ? coursesBuffer.length : null,
        reglesInclusion: [],
        coursExclus: []
    };
}

function sendBufferToJava() {
    if (!window.javaApp) {
        alert("Erreur: Le pont Java n'est pas connecté.");
        return;
    }
    if (coursesBuffer.length === 0) {
        alert("Veuillez ajouter au moins un cours avant de générer les horaires.");
        return;
    }

    if (!hasInitializedFilters) {
        resetFilterStateToDefault();
        hasInitializedFilters = true;
    } else {
        pruneFilterStateWithCourses();
    }
    reconcilePinnedSchedulesWithCourses();

    const jsonCourses = JSON.stringify(coursesBuffer);
    const jsonFilter = JSON.stringify(filterState);
    window.javaApp.sendSchedules(jsonCourses, jsonFilter);
}

/* =========================================================================
Affichage, navigation, épinglage et suppression des horaires
========================================================================= */

// Appelée directement par Java via JSObject.call("displaySchedules", jsonString)
function displaySchedules(jsonString) {
    const incomingSchedules = JSON.parse(jsonString);
    const incomingById = new Map();

    incomingSchedules.forEach(sched => {
        incomingById.set(computeScheduleId(sched), sched);
    });

    const combined = [];
    const addedIds = new Set();

    // 1. Les horaires épinglés restent en tête même lors d'un changement de filtres
    pinnedSchedules.forEach(pin => {
        const matched = incomingById.has(pin.id);
        if (matched) {
            pin.groups = incomingById.get(pin.id);
        }
        combined.push({
            id: pin.id,
            groups: pin.groups,
            pinned: true,
            matchedCurrentFilter: matched,
            displayNumber: 0
        });
        addedIds.add(pin.id);
    });

    // 2. Ajout des autres horaires retournés par le filtre
    incomingSchedules.forEach(sched => {
        const id = computeScheduleId(sched);
        if (!addedIds.has(id)) {
            combined.push({
                id: id,
                groups: sched,
                pinned: false,
                matchedCurrentFilter: true,
                displayNumber: 0
            });
            addedIds.add(id);
        }
    });

    // 3. Attribution des numéros fixes pour cette génération/ce filtre
    combined.forEach((item, idx) => {
        item.displayNumber = idx + 1;
    });

    displayedSchedules = combined;
    currentScheduleIndex = 0;

    document.querySelector('.form-container').classList.add('hidden');
    document.querySelector('.horaires-container').classList.remove('hidden');

    updateFilterBadge();
    updateScheduleView();
}

function hourLimit(currentGroups) {
    let maxHour = 19;
    currentGroups.forEach(groupe => {
        groupe.periodes.forEach(periode => {
            const hFin = parseInt(periode.hFin, 10);
            const mFin = parseInt(periode.mFin, 10);
            const endHour = mFin > 0 ? hFin + 1 : hFin;
            if (endHour > maxHour) maxHour = endHour;
        });
    });
    return Math.min(23, maxHour);
}

function renderStatusBar() {
    const statusBar = document.getElementById('scheduleStatusBar');
    statusBar.innerHTML = '';

    const pinnedCount = displayedSchedules.filter(s => s.pinned).length;
    const totalCount = displayedSchedules.length;

    const countSpan = document.createElement('span');
    if (pinnedCount > 0) {
        countSpan.innerHTML = `<strong>${totalCount}</strong> horaire${totalCount > 1 ? 's' : ''} (${pinnedCount} épinglé${pinnedCount > 1 ? 's' : ''})`;
    } else {
        countSpan.innerHTML = `<strong>${totalCount}</strong> horaire${totalCount > 1 ? 's' : ''}`;
    }
    statusBar.appendChild(countSpan);

    if (filterState.nbCoursTotal !== null) {
        const pill = document.createElement('span');
        pill.className = 'status-pill';
        pill.textContent = `Total : ${filterState.nbCoursTotal} cours`;
        statusBar.appendChild(pill);
    }

    filterState.reglesInclusion.forEach(rule => {
        const pill = document.createElement('span');
        pill.className = 'status-pill';
        pill.textContent = `${rule.nombre} parmi {${rule.cours.join(', ')}}`;
        statusBar.appendChild(pill);
    });

    if (filterState.coursExclus.length > 0) {
        const pill = document.createElement('span');
        pill.className = 'status-pill exclude-pill';
        pill.textContent = `Exclus : ${filterState.coursExclus.join(', ')}`;
        statusBar.appendChild(pill);
    }
}

function updatePinButton() {
    const btnPin = document.getElementById('btnPin');
    if (displayedSchedules.length === 0) {
        btnPin.disabled = true;
        btnPin.textContent = 'Épingler';
        btnPin.classList.remove('btn-pinned-active');
        return;
    }

    btnPin.disabled = false;
    const current = displayedSchedules[currentScheduleIndex];
    if (current.pinned) {
        btnPin.innerHTML = `${PIN_SVG} Retirer l'épingle`;
        btnPin.classList.add('btn-pinned-active');
    } else {
        btnPin.innerHTML = `${PIN_SVG} Épingler`;
        btnPin.classList.remove('btn-pinned-active');
    }
}

function updateScheduleView() {
    const nav = document.getElementById('scheduleNav');
    const grid = document.getElementById('scheduleGrid');
    const noScheduleMsg = document.getElementById('noScheduleMessage');
    const btnEffacer = document.getElementById('btnEffacer');

    nav.innerHTML = '';
    grid.innerHTML = '';
    renderStatusBar();
    updatePinButton();

    if (displayedSchedules.length === 0) {
        grid.style.display = 'none';
        noScheduleMsg.style.display = 'flex';
        btnEffacer.disabled = true;
        return;
    }

    const currentEntry = displayedSchedules[currentScheduleIndex];
    const currentGroups = currentEntry.groups;
    const nbHourRows = (hourLimit(currentGroups) - 8) * 2 + 1;

    grid.style.gridTemplateRows = `40px repeat(${nbHourRows}, 30px)`;
    grid.style.display = 'grid';
    noScheduleMsg.style.display = 'none';
    btnEffacer.disabled = false;

    // 1. Barre de navigation (numéros stables + icône d'épingle pour les favoris)
    displayedSchedules.forEach((entry, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.innerHTML = entry.pinned
            ? `${PIN_SVG}<span>Horaire ${entry.displayNumber}</span>`
            : `<span>Horaire ${entry.displayNumber}</span>`;

        if (entry.pinned) btn.classList.add('pinned-tab');
        if (idx === currentScheduleIndex) btn.classList.add('active');

        btn.onclick = () => {
            currentScheduleIndex = idx;
            updateScheduleView();
        };
        nav.appendChild(btn);
    });

    // 2. Axes et quadrillé
    const timeHeader = document.createElement('div');
    timeHeader.className = 'day-header';
    timeHeader.style.borderRight = '2px solid #ccc';
    grid.appendChild(timeHeader);

    const days = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"];
    days.forEach(day => {
        const header = document.createElement('div');
        header.className = 'day-header';
        header.textContent = day;
        grid.appendChild(header);
    });

    for (let i = 0; i < nbHourRows; i += 2) {
        const hour = 8 + i / 2;
        const timeLabel = document.createElement('div');
        timeLabel.className = 'time-label';
        timeLabel.textContent = `${hour}:00`;
        timeLabel.style.gridRow = `${i + 2} / ${i + 4}`;
        timeLabel.style.gridColumn = '1';
        grid.appendChild(timeLabel);
    }

    for (let i = 0; i < nbHourRows; i++) {
        for (let j = 0; j < 5; j++) {
            const gridCell = document.createElement('div');
            gridCell.className = 'grid-cell';
            gridCell.style.gridRow = `${i + 2}`;
            gridCell.style.gridColumn = `${j + 2}`;
            grid.appendChild(gridCell);
        }
    }

    // 3. Blocs de cours (texte inchangé, cliquables pour voir prof et locaux)
    const courseColorMap = {};
    let colorIndex = 0;

    currentGroups.forEach(groupe => {
        if (!courseColorMap[groupe.sigle]) {
            courseColorMap[groupe.sigle] = CLASS_COLORS[colorIndex % CLASS_COLORS.length];
            colorIndex++;
        }
        const color = courseColorMap[groupe.sigle];

        groupe.periodes.forEach(p => {
            const block = document.createElement('div');
            block.className = 'class-block';
            block.style.backgroundColor = color;
            block.title = 'Cliquer pour voir les détails (professeur et local)';

            const column = days.indexOf(p.jour) + 2;
            const rowStart = (parseInt(p.hDebut, 10) - 8) * 2 + (parseInt(p.mDebut, 10) / 30) + 2;
            const rowEnd = (parseInt(p.hFin, 10) - 8) * 2 + (parseInt(p.mFin, 10) / 30) + 2;

            block.style.gridColumn = `${column}`;
            block.style.gridRow = `${rowStart} / ${rowEnd}`;

            block.innerHTML = `<span><b>${escapeHtml(groupe.sigle)}</b> (${escapeHtml(groupe.groupe)})</span>-<b>${escapeHtml(groupe.nom)}</b>`;
            block.onclick = () => openCourseDetailModal(groupe, p, color);
            grid.appendChild(block);
        });
    });
}

function sortDisplayedSchedulesKeepingNumbers() {
    const pinOrder = new Map();
    pinnedSchedules.forEach((p, idx) => pinOrder.set(p.id, idx));

    displayedSchedules.sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        if (a.pinned && b.pinned) {
            return pinOrder.get(a.id) - pinOrder.get(b.id);
        }
        return a.displayNumber - b.displayNumber;
    });
}

function togglePinCurrentSchedule() {
    if (displayedSchedules.length === 0) return;

    const current = displayedSchedules[currentScheduleIndex];
    if (!current.pinned) {
        current.pinned = true;
        if (!pinnedSchedules.some(p => p.id === current.id)) {
            pinnedSchedules.push({ id: current.id, groups: current.groups });
        }
    } else {
        current.pinned = false;
        pinnedSchedules = pinnedSchedules.filter(p => p.id !== current.id);
    }

    const targetId = current.id;
    sortDisplayedSchedulesKeepingNumbers();
    currentScheduleIndex = displayedSchedules.findIndex(s => s.id === targetId);

    updateScheduleView();
}

function deleteCurrentSchedule() {
    if (displayedSchedules.length === 0) return;

    const target = displayedSchedules[currentScheduleIndex];
    if (target.pinned) {
        pinnedSchedules = pinnedSchedules.filter(p => p.id !== target.id);
    }

    // Supprime l'horaire sans modifier les displayNumber des horaires restants
    displayedSchedules.splice(currentScheduleIndex, 1);

    if (currentScheduleIndex >= displayedSchedules.length) {
        currentScheduleIndex = Math.max(0, displayedSchedules.length - 1);
    }

    updateScheduleView();
}

function returnToForm() {
    closeFilterDrawer();
    closeCourseDetailModal();
    document.querySelector('.horaires-container').classList.add('hidden');
    document.querySelector('.form-container').classList.remove('hidden');
}

/* =========================================================================
Modale de détails d'un cours (clic dans la grille horaire)
========================================================================= */

function openCourseDetailModal(groupe, clickedPeriod, color) {
    const backdrop = document.getElementById('courseDetailBackdrop');
    const colorBar = document.getElementById('courseDetailColorBar');
    const title = document.getElementById('courseDetailTitle');
    const content = document.getElementById('courseDetailContent');

    colorBar.style.backgroundColor = color;
    title.textContent = `${groupe.sigle} - ${groupe.nom}`;

    const profHtml = groupe.professeur && groupe.professeur.trim() !== ''
        ? escapeHtml(groupe.professeur)
        : '<span class="modal-muted">Non spécifié</span>';

    const clickedLocalHtml = clickedPeriod && clickedPeriod.local && clickedPeriod.local.trim() !== ''
        ? escapeHtml(clickedPeriod.local)
        : '<span class="modal-muted">Non spécifié</span>';

    const periodsHtml = (groupe.periodes || []).map(p => {
        const isClicked = p === clickedPeriod;
        const localPart = p.local && p.local.trim() !== ''
            ? ` <span class="period-local-tag">— Local : ${escapeHtml(p.local)}</span>`
            : '';
        return `<li class="${isClicked ? 'clicked-period' : ''}">${escapeHtml(p.jour)} : ${formatTime(p.hDebut, p.mDebut)} à ${formatTime(p.hFin, p.mFin)}${localPart}</li>`;
    }).join('');

    content.innerHTML = `
        <div class="modal-info-row">
            <span class="modal-info-label">Groupe :</span>
            <span>${escapeHtml(groupe.groupe)}</span>
        </div>
        <div class="modal-info-row">
            <span class="modal-info-label">Professeur :</span>
            <span>${profHtml}</span>
        </div>
        <div class="modal-info-row">
            <span class="modal-info-label">Local :</span>
            <span>${clickedLocalHtml}</span>
        </div>
        <div>
            <span class="modal-info-label">Périodes :</span>
            <ul class="modal-periods-list">${periodsHtml}</ul>
        </div>
    `;

    backdrop.classList.remove('hidden');
}

function closeCourseDetailModal() {
    document.getElementById('courseDetailBackdrop').classList.add('hidden');
}

/* =========================================================================
Composant réutilisable : sélecteur de cours filtrable (SIGLE - NOM)
========================================================================= */

function createCoursePicker(containerEl, initialSigles, options) {
    const opts = options || {};
    let selectedSigles = Array.isArray(initialSigles) ? [...initialSigles] : [];

    containerEl.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'course-picker';

    const tagsEl = document.createElement('div');
    tagsEl.className = 'picker-tags';

    const inputWrapper = document.createElement('div');
    inputWrapper.className = 'picker-input-wrapper';

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'picker-search';
    searchInput.placeholder = opts.placeholder || 'Rechercher un cours (SIGLE - Nom)...';

    const dropdownEl = document.createElement('div');
    dropdownEl.className = 'picker-dropdown hidden';

    inputWrapper.appendChild(searchInput);
    inputWrapper.appendChild(dropdownEl);
    wrapper.appendChild(tagsEl);
    wrapper.appendChild(inputWrapper);
    containerEl.appendChild(wrapper);

    function renderTags() {
        tagsEl.innerHTML = '';
        selectedSigles.forEach(sigle => {
            const tag = document.createElement('span');
            tag.className = 'picker-tag' + (opts.variant === 'exclude' ? ' exclude-tag' : '');

            const textSpan = document.createElement('span');
            textSpan.textContent = getCourseLabelBySigle(sigle);

            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'picker-tag-remove';
            removeBtn.textContent = '×';
            removeBtn.title = 'Retirer';
            removeBtn.onclick = () => {
                selectedSigles = selectedSigles.filter(s => s !== sigle);
                renderTags();
                renderDropdown();
            };

            tag.appendChild(textSpan);
            tag.appendChild(removeBtn);
            tagsEl.appendChild(tag);
        });
    }

    function getMatchingCourses() {
        const query = normalizeText(searchInput.value.trim());
        return coursesBuffer.filter(c => {
            if (selectedSigles.includes(c.sigle)) return false;
            if (!query) return true;
            const label = normalizeText(`${c.sigle} - ${c.nom}`);
            return label.includes(query);
        });
    }

    function renderDropdown() {
        const matches = getMatchingCourses();
        dropdownEl.innerHTML = '';

        if (matches.length === 0) {
            const emptyDiv = document.createElement('div');
            emptyDiv.className = 'picker-empty';
            emptyDiv.textContent = coursesBuffer.length === selectedSigles.length
                ? 'Tous les cours sont déjà sélectionnés.'
                : 'Aucun cours correspondant.';
            dropdownEl.appendChild(emptyDiv);
            return;
        }

        matches.forEach(cours => {
            const option = document.createElement('div');
            option.className = 'picker-option';
            option.textContent = `${cours.sigle} - ${cours.nom}`;

            option.onmousedown = (e) => {
                e.preventDefault();
                selectedSigles.push(cours.sigle);
                searchInput.value = '';
                renderTags();
                renderDropdown();
            };
            dropdownEl.appendChild(option);
        });
    }

    searchInput.addEventListener('focus', () => {
        renderDropdown();
        dropdownEl.classList.remove('hidden');
    });

    searchInput.addEventListener('input', () => {
        renderDropdown();
        dropdownEl.classList.remove('hidden');
    });

    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const matches = getMatchingCourses();
            if (matches.length > 0) {
                selectedSigles.push(matches[0].sigle);
                searchInput.value = '';
                renderTags();
                renderDropdown();
            }
        } else if (e.key === 'Escape') {
            dropdownEl.classList.add('hidden');
            searchInput.blur();
        }
    });

    searchInput.addEventListener('blur', () => {
        dropdownEl.classList.add('hidden');
    });

    renderTags();

    return {
        getSelected: () => [...selectedSigles],
        setSelected: (sigles) => {
            selectedSigles = [...sigles];
            renderTags();
        }
    };
}

/* =========================================================================
Panneau de filtrage (Drawer)
========================================================================= */

function countActiveFilters() {
    let count = 0;
    if (filterState.nbCoursTotal !== null) count++;
    count += filterState.reglesInclusion.length;
    if (filterState.coursExclus.length > 0) count++;
    return count;
}

function updateFilterBadge() {
    const badge = document.getElementById('filterBadge');
    const count = countActiveFilters();
    if (count > 0) {
        badge.textContent = String(count);
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

function openFilterDrawer() {
    populateFilterDrawer();
    document.getElementById('filterBackdrop').classList.remove('hidden');
    document.getElementById('filterDrawer').classList.remove('hidden');
}

function closeFilterDrawer() {
    document.getElementById('filterBackdrop').classList.add('hidden');
    document.getElementById('filterDrawer').classList.add('hidden');
}

function populateFilterDrawer() {
    const totalInput = document.getElementById('filterTotalCourses');
    totalInput.max = Math.max(1, coursesBuffer.length);
    totalInput.value = filterState.nbCoursTotal !== null ? filterState.nbCoursTotal : '';

    const rulesContainer = document.getElementById('includeRulesContainer');
    rulesContainer.innerHTML = '';
    drawerIncludeRules = [];

    filterState.reglesInclusion.forEach(rule => {
        renderIncludeRuleCard(rule.nombre, rule.cours);
    });
    updateNoIncludeRulesMessage();

    const excludeContainer = document.getElementById('excludePickerContainer');
    drawerExcludePicker = createCoursePicker(excludeContainer, filterState.coursExclus, {
        variant: 'exclude',
        placeholder: 'Rechercher un cours à exclure (SIGLE - Nom)...'
    });
}

function updateNoIncludeRulesMessage() {
    const msg = document.getElementById('noIncludeRulesMsg');
    if (drawerIncludeRules.length === 0) {
        msg.classList.remove('hidden');
    } else {
        msg.classList.add('hidden');
    }
}

function addIncludeRule() {
    renderIncludeRuleCard(1, []);
    updateNoIncludeRulesMessage();
}

function renderIncludeRuleCard(initialCount, initialCourses) {
    const rulesContainer = document.getElementById('includeRulesContainer');

    const card = document.createElement('div');
    card.className = 'include-rule-card';

    const header = document.createElement('div');
    header.className = 'include-rule-header';

    const countWrapper = document.createElement('div');
    countWrapper.className = 'include-rule-count';
    countWrapper.innerHTML = `
        <span>Contient</span>
        <input type="number" class="rule-count-input" min="1" max="${Math.max(1, coursesBuffer.length)}" value="${initialCount}">
        <span>cours parmi :</span>
    `;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'icon-close-btn';
    removeBtn.textContent = '×';
    removeBtn.title = 'Supprimer cette règle';

    header.appendChild(countWrapper);
    header.appendChild(removeBtn);

    const pickerContainer = document.createElement('div');
    const picker = createCoursePicker(pickerContainer, initialCourses, {
        placeholder: 'Ajouter un cours (SIGLE - Nom)...'
    });

    card.appendChild(header);
    card.appendChild(pickerContainer);
    rulesContainer.appendChild(card);

    const ruleEntry = {
        card: card,
        countInput: countWrapper.querySelector('.rule-count-input'),
        picker: picker
    };
    drawerIncludeRules.push(ruleEntry);

    removeBtn.onclick = () => {
        drawerIncludeRules = drawerIncludeRules.filter(r => r !== ruleEntry);
        card.remove();
        updateNoIncludeRulesMessage();
    };
}

function resetFilters() {
    document.getElementById('filterTotalCourses').value = '';
    document.getElementById('includeRulesContainer').innerHTML = '';
    drawerIncludeRules = [];
    updateNoIncludeRulesMessage();

    if (drawerExcludePicker) {
        drawerExcludePicker.setSelected([]);
    }
}

function applyFilters() {
    if (!window.javaApp) {
        alert("Erreur: Le pont Java n'est pas connecté.");
        return;
    }

    const totalRaw = document.getElementById('filterTotalCourses').value.trim();
    let nbCoursTotal = null;
    if (totalRaw !== '') {
        nbCoursTotal = parseInt(totalRaw, 10);
        if (isNaN(nbCoursTotal) || nbCoursTotal < 1) {
            alert("Le nombre de cours total doit être un entier positif (ou laissé vide).");
            return;
        }
    }

    const reglesInclusion = [];
    for (let i = 0; i < drawerIncludeRules.length; i++) {
        const entry = drawerIncludeRules[i];
        const selected = entry.picker.getSelected();
        if (selected.length === 0) continue;

        const nombre = parseInt(entry.countInput.value, 10);
        if (isNaN(nombre) || nombre < 1) {
            alert(`La règle d'inclusion #${i + 1} doit demander au moins 1 cours.`);
            return;
        }
        if (nombre > selected.length) {
            alert(`La règle d'inclusion #${i + 1} demande ${nombre} cours parmi seulement ${selected.length} sélectionné(s).`);
            return;
        }

        reglesInclusion.push({ nombre, cours: selected });
    }

    const coursExclus = drawerExcludePicker ? drawerExcludePicker.getSelected() : [];

    filterState = {
        nbCoursTotal,
        reglesInclusion,
        coursExclus
    };

    closeFilterDrawer();
    updateFilterBadge();
    window.javaApp.applyFilters(JSON.stringify(filterState));
}

/* =========================================================================
Raccourcis clavier et initialisation
========================================================================= */

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const modal = document.getElementById('courseDetailBackdrop');
        const drawer = document.getElementById('filterDrawer');
        if (!modal.classList.contains('hidden')) {
            closeCourseDetailModal();
        } else if (!drawer.classList.contains('hidden')) {
            closeFilterDrawer();
        }
    }
});

renderList();
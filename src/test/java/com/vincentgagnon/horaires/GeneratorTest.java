package com.vincentgagnon.horaires;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

class GeneratorTest {

    private Generator generator;
    private Cours mat1000;
    private Cours ift1025;
    private Cours mat1600;
    private Cours stt1700;

    @BeforeEach
    void setUp() {
        generator = new Generator();

        // MAT1000 : A (Lun 8:30-10:30 en Z-101, Mer 8:30-10:30 en Z-205), B (Mar 13:30-15:30 en Z-102)
        mat1000 = creerCours("MAT1000", "Analyse 1", List.of(
                new Groupe("A", "Prof A", List.of(
                        new Periode("Lundi", 8, 30, 10, 30, "Z-101"),
                        new Periode("Mercredi", 8, 30, 10, 30, "Z-205")
                )),
                new Groupe("B", "Prof B", List.of(
                        new Periode("Mardi", 13, 30, 15, 30, "Z-102")
                ))
        ));

        // IFT1025 : A (Lun 9:30-11:30 -> conflit partiel avec MAT1000-A et MAT1600-A), B (Jeu 10:30-12:30)
        ift1025 = creerCours("IFT1025", "Programmation 2", List.of(
                new Groupe("A", "Prof C", List.of(
                        new Periode("Lundi", 9, 30, 11, 30, "AA-1140")
                )),
                new Groupe("B", "Prof D", List.of(
                        new Periode("Jeudi", 10, 30, 12, 30, "AA-1140")
                ))
        ));

        // MAT1600 : A (Lun 10:30-12:30 -> adjacent à MAT1000-A donc valide, mais conflit avec IFT1025-A)
        mat1600 = creerCours("MAT1600", "Algèbre linéaire", List.of(
                new Groupe("A", "Prof E", List.of(
                        new Periode("Lundi", 10, 30, 12, 30, "Z-205")
                ))
        ));

        // STT1700 : A (Mar 13:30-15:30 -> conflit total avec MAT1000-B malgré un local différent), B (Ven 8:30-10:30)
        stt1700 = creerCours("STT1700", "Introduction à la statistique", List.of(
                new Groupe("A", "Prof F", List.of(
                        new Periode("Mardi", 13, 30, 15, 30, "B-2245")
                )),
                new Groupe("B", "Prof G", List.of(
                        new Periode("Vendredi", 8, 30, 10, 30, "B-2245")
                ))
        ));

        generator.setCourses(new Cours[]{mat1000, ift1025, mat1600, stt1700});
    }

    private Cours creerCours(String sigle, String nom, List<Groupe> groupes) {
        Cours cours = new Cours(sigle, nom, groupes);
        cours.addBidirectionalGroupRelations();
        return cours;
    }

    private Set<String> extraireSigles(Groupe[] horaire) {
        return Arrays.stream(horaire)
                .map(g -> g.getCours().getSigle())
                .collect(Collectors.toSet());
    }

    @Test
    void testConflitsPartielsEtCoursAdjacents() {
        // Avec MAT1000, IFT1025 et MAT1600 (3 cours requis) :
        // Seuls (MAT1000-A, IFT1025-B, MAT1600-A) et (MAT1000-B, IFT1025-B, MAT1600-A) sont sans conflit.
        // MAT1000-A (8:30-10:30) et MAT1600-A (10:30-12:30) se suivent sans chevauchement et doivent être acceptés.
        generator.setCourses(new Cours[]{mat1000, ift1025, mat1600});
        FilterCriteria filter = new FilterCriteria(3, Collections.emptyList(), Collections.emptyList());

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(2, horaires.length);
        for (Groupe[] horaire : horaires) {
            assertEquals(3, horaire.length);
            boolean contientIftA = Arrays.stream(horaire)
                    .anyMatch(g -> g.getCours().getSigle().equals("IFT1025") && g.getNom().equals("A"));
            assertFalse(contientIftA, "IFT1025-A entre en conflit avec MAT1600-A et ne devrait pas apparaître.");
        }
    }

    @Test
    void testConflitTotalSurQuatreCours() {
        // Sur les 4 cours :
        // - MAT1000-A + IFT1025-B + MAT1600-A est compatible avec STT1700-A et STT1700-B (2 horaires)
        // - MAT1000-B + IFT1025-B + MAT1600-A est en conflit avec STT1700-A -> seul STT1700-B passe (1 horaire)
        FilterCriteria filter = new FilterCriteria(4, Collections.emptyList(), Collections.emptyList());

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(3, horaires.length);
        for (Groupe[] horaire : horaires) {
            assertEquals(4, horaire.length);
        }
    }

    @Test
    void testConflitDetecteMemeAvecLocauxDifferents() {
        Cours c1 = creerCours("C1", "Cours 1", List.of(
                new Groupe("A", "Prof 1", List.of(new Periode("Mardi", 13, 30, 15, 30, "Z-102")))
        ));
        Cours c2 = creerCours("C2", "Cours 2", List.of(
                new Groupe("A", "Prof 2", List.of(new Periode("Mardi", 13, 30, 15, 30, "B-2245")))
        ));
        generator.setCourses(new Cours[]{c1, c2});
        FilterCriteria filter = new FilterCriteria(2, Collections.emptyList(), Collections.emptyList());

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(0, horaires.length, "Deux périodes au même moment doivent entrer en conflit même si les locaux diffèrent.");
    }

    @Test
    void testFiltreNombreDeCoursTotal() {
        // nbCoursTotal = 1 -> chaque groupe individuel est un horaire valide : 2 + 2 + 1 + 2 = 7
        FilterCriteria filter = new FilterCriteria(1, Collections.emptyList(), Collections.emptyList());

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(7, horaires.length);
        for (Groupe[] horaire : horaires) {
            assertEquals(1, horaire.length);
        }
    }

    @Test
    void testSansFiltreNeGenereAucunHoraireVide() {
        // 2 cours sans conflit (MAT1600: 1 grp, STT1700: 2 grps)
        // Sous-ensembles non vides : {MAT1600} (1), {STT1700} (2), {MAT1600, STT1700} (2) => 5 horaires
        generator.setCourses(new Cours[]{mat1600, stt1700});
        FilterCriteria filter = new FilterCriteria();

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(5, horaires.length);
        for (Groupe[] horaire : horaires) {
            assertTrue(horaire.length >= 1, "Aucun horaire vide ne devrait être retourné.");
        }
    }

    @Test
    void testFiltreCoursExclus() {
        // 3 cours en excluant STT1700 => force {MAT1000, IFT1025, MAT1600} => 2 horaires valides
        FilterCriteria filter = new FilterCriteria(
                3,
                Collections.emptyList(),
                List.of("STT1700")
        );

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(2, horaires.length);
        for (Groupe[] horaire : horaires) {
            assertFalse(extraireSigles(horaire).contains("STT1700"));
        }
    }

    @Test
    void testFiltreRegleInclusionAuMoinsX() {
        // 2 cours au total, contenant au moins 1 cours parmi {MAT1000, MAT1600} :
        // {MAT1000, IFT1025} -> 3 | {MAT1000, MAT1600} -> 2 | {MAT1000, STT1700} -> 3
        // {IFT1025, MAT1600} -> 1 | {MAT1600, STT1700} -> 2 | {IFT1025, STT1700} -> exclu (0/2)
        // Total = 11 horaires valides
        FilterCriteria filter = new FilterCriteria(
                2,
                List.of(new RegleInclusion(1, List.of("MAT1000", "MAT1600"))),
                Collections.emptyList()
        );

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(11, horaires.length);
        boolean aHoraireAvecLesDeux = false;
        for (Groupe[] horaire : horaires) {
            Set<String> sigles = extraireSigles(horaire);
            assertEquals(2, sigles.size());
            assertTrue(sigles.contains("MAT1000") || sigles.contains("MAT1600"));
            if (sigles.contains("MAT1000") && sigles.contains("MAT1600")) {
                aHoraireAvecLesDeux = true;
            }
        }
        assertTrue(aHoraireAvecLesDeux, "La règle '<' autorise plus que X cours parmi la liste.");
    }

    @Test
    void testCombinaisonReglesMultiplesEtExclusion() {
        // 2 cours : obligatoire MAT1000 ET au moins 1 parmi {IFT1025, STT1700}, mais IFT1025 est exclu
        // Seule combinaison possible : {MAT1000, STT1700} => 3 horaires valides (B+A est en conflit)
        FilterCriteria filter = new FilterCriteria(
                2,
                List.of(
                        new RegleInclusion(1, List.of("MAT1000")),
                        new RegleInclusion(1, List.of("IFT1025", "STT1700"))
                ),
                List.of("IFT1025")
        );

        Groupe[][] horaires = generator.generate(filter);

        assertEquals(3, horaires.length);
        for (Groupe[] horaire : horaires) {
            Set<String> sigles = extraireSigles(horaire);
            assertEquals(Set.of("MAT1000", "STT1700"), sigles);
        }
    }

    @Test
    void testCriteresImpossiblesRetournentTableauVide() {
        // 1. Plus de cours demandés que disponibles
        FilterCriteria tropDeCours = new FilterCriteria(5, Collections.emptyList(), Collections.emptyList());
        assertEquals(0, generator.generate(tropDeCours).length);

        // 2. Contradiction : cours requis par une règle d'inclusion mais aussi exclu
        FilterCriteria contradictoire = new FilterCriteria(
                2,
                List.of(new RegleInclusion(1, List.of("MAT1600"))),
                List.of("MAT1600")
        );
        assertEquals(0, generator.generate(contradictoire).length);

        // 3. Tous les groupes sont en conflit
        Cours c1 = creerCours("C1", "Cours 1", List.of(
                new Groupe("A", "", List.of(new Periode("Lundi", 10, 0, 12, 0, "Z-101")))
        ));
        Cours c2 = creerCours("C2", "Cours 2", List.of(
                new Groupe("A", "", List.of(new Periode("Lundi", 11, 0, 13, 0, "Z-202")))
        ));
        generator.setCourses(new Cours[]{c1, c2});
        FilterCriteria tousEnConflit = new FilterCriteria(2, Collections.emptyList(), Collections.emptyList());
        assertEquals(0, generator.generate(tousEnConflit).length);
    }
}
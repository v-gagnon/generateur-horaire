package com.vincentgagnon.horaires;

import java.util.ArrayList;
import java.util.LinkedList;
import java.util.HashSet;
import java.util.List;

public class Generator {
    private Cours[] repertoireCours;

    public void setCourses(Cours[] repertoireCours) {
        this.repertoireCours = repertoireCours;
    }

    public Groupe[][] generate(FilterCriteria filter) {
        if (filter == null || repertoireCours == null) return new Groupe[0][0];

        Cours[][] classCombinations = generateClassCombinations(filter);
        Groupe[][] horaires = generateHoraires(classCombinations);
        return filterHoraires(horaires);
    }

    private Cours[][] generateClassCombinations(FilterCriteria filter) {
        LinkedList<Cours[]> classCombinations = new LinkedList<>();

        ArrayList<Cours> classOptions = new ArrayList<>();
        List<String> coursExclus = filter.getCoursExclus();
        for (Cours cours: repertoireCours) {
            if (!coursExclus.contains(cours.getSigle())) classOptions.add(cours);
        }

        for (long i=0; i<Math.pow(2, classOptions.size()); i++) {
            LinkedList<Cours> selectedClasses = new LinkedList<>();
            long j = i;
            int classIndex = 0;
            while (j > 0) {
                if ((j % 2) == 1) selectedClasses.add(classOptions.get(classIndex));
                j = j >> 1;
                classIndex ++;
            }

            Integer nbCours = filter.getNbCoursTotal();
            if (nbCours != null && selectedClasses.size() != nbCours) continue;

            List<RegleInclusion> regles = filter.getReglesInclusion();
            boolean validCourses = true;
            for (RegleInclusion regle: regles) {
                List<String> coursObligatoires = regle.getCours();
                int nbCoursObligatoires = 0;

                for (Cours cours : selectedClasses) {
                    if(coursObligatoires.contains(cours.getSigle())) nbCoursObligatoires++;
                }

                if (nbCoursObligatoires < regle.getNombre()) {
                    validCourses = false;
                    break;
                }
            }

            if (validCourses) classCombinations.add(selectedClasses.toArray(new Cours[0]));
        }
        
        return classCombinations.toArray(new Cours[0][0]);
    }

    private Groupe[][] generateHoraires(Cours[][] classCombinations) {
        LinkedList<Groupe[]> horaires = new LinkedList<>();
        for (Cours[] classCombination: classCombinations) {
            ArrayList<Groupe[]> horaireForClass = convertHoraires(generateHoraire(classCombination, 0));
            horaires.addAll(horaireForClass);
        }

        return horaires.toArray(new Groupe[0][0]);
    }

    private ArrayList<LinkedList<Groupe>> generateHoraire(Cours[] classCombination, int index) {
        if (classCombination.length == 0) return new ArrayList<>();
        if (index == classCombination.length - 1) {
            ArrayList<LinkedList<Groupe>> groupesChoicesList = new ArrayList<>();
            for (Groupe groupe: classCombination[index].getGroupes()) {
                LinkedList<Groupe> groupesChoices = new LinkedList<>();
                groupesChoices.add(groupe);
                groupesChoicesList.add(groupesChoices);
            }

            return groupesChoicesList;
        }

        ArrayList<LinkedList<Groupe>> groupesChoicesList = new ArrayList<>();
        for (Groupe groupe: classCombination[index].getGroupes()) {
            for (LinkedList<Groupe> groupesChoices : generateHoraire(classCombination, index+1)) {
                groupesChoices.addFirst(groupe);
                groupesChoicesList.add(groupesChoices);
            }
        }

        return groupesChoicesList;
    }

    public ArrayList<Groupe[]> convertHoraires(ArrayList<LinkedList<Groupe>> dynamicSchedules) {
        ArrayList<Groupe[]> fixedSchedules = new ArrayList<>(dynamicSchedules.size());

        for (LinkedList<Groupe> path : dynamicSchedules) {
            Groupe[] scheduleArray = path.toArray(new Groupe[0]);
            fixedSchedules.add(scheduleArray);
        }

        return fixedSchedules;
    }

    private Groupe[][] filterHoraires(Groupe[][] horaires) {
        LinkedList<Groupe[]> horairesValides = new LinkedList<>();
        for (Groupe[] horaire: horaires) {
            HashSet<Periode> periodes = new HashSet<>();
            boolean horaireValide = true;
            
            horaireLoop: for (Groupe groupe: horaire) {
                for (Periode periode : groupe.getPeriodes()) {
                    for (Periode bloc: periode.getBlocsHoraire()) {
                        if (periodes.contains(bloc)) {
                            horaireValide = false;
                            break horaireLoop;
                        }
                        else {
                            periodes.add(bloc);
                        }
                    }
                }
            }
            
            if (horaireValide) horairesValides.add(horaire);
        }
        
        return horairesValides.toArray(new Groupe[0][0]);
    }
}

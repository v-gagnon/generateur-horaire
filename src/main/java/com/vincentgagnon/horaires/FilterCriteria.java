package com.vincentgagnon.horaires;

import java.util.ArrayList;
import java.util.List;

public class FilterCriteria {
    private Integer nbCoursTotal; // null si aucune limite
    private List<RegleInclusion> reglesInclusion = new ArrayList<>();
    private List<String> coursExclus = new ArrayList<>();

    public FilterCriteria() {}

    public FilterCriteria(Integer nbCoursTotal, List<RegleInclusion> reglesInclusion, List<String> coursExclus) {
        this.nbCoursTotal = nbCoursTotal;
        setReglesInclusion(reglesInclusion);
        setCoursExclus(coursExclus);
    }

    public Integer getNbCoursTotal() {
        return nbCoursTotal;
    }

    public void setNbCoursTotal(Integer nbCoursTotal) {
        this.nbCoursTotal = nbCoursTotal;
    }

    public List<RegleInclusion> getReglesInclusion() {
        return reglesInclusion;
    }

    public void setReglesInclusion(List<RegleInclusion> reglesInclusion) {
        this.reglesInclusion = (reglesInclusion != null) ? reglesInclusion : new ArrayList<>();
    }

    public List<String> getCoursExclus() {
        return coursExclus;
    }

    public void setCoursExclus(List<String> coursExclus) {
        this.coursExclus = (coursExclus != null) ? coursExclus : new ArrayList<>();
    }
}
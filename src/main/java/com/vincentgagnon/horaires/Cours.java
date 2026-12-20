package com.vincentgagnon.horaires;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public class Cours {
    private String sigle;
    private String nom;
    private List<Groupe> groupes = new ArrayList<>();

    public Cours() {}

    public Cours(String sigle, String nom, List<Groupe> groupes) {
        this.sigle = sigle;
        this.nom = nom;
        setGroupes(groupes);
    }

    public void addBidirectionalGroupRelations() {
        for (Groupe groupe : groupes) {
            groupe.setCours(this);
        }
    }

    public String getSigle() {
        return sigle;
    }

    public void setSigle(String sigle) {
        this.sigle = sigle;
    }

    public String getNom() {
        return nom;
    }

    public void setNom(String nom) {
        this.nom = nom;
    }

    public List<Groupe> getGroupes() {
        return groupes;
    }

    public void setGroupes(List<Groupe> groupes) {
        this.groupes = (groupes != null) ? groupes : new ArrayList<>();
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Cours other)) return false;
        return Objects.equals(sigle, other.sigle);
    }

    @Override
    public int hashCode() {
        return Objects.hash(sigle);
    }
}
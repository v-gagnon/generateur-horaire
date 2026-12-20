package com.vincentgagnon.horaires;

import com.fasterxml.jackson.annotation.JsonIgnore;

import java.util.ArrayList;
import java.util.List;

public class Groupe {
    private String nom;
    private String professeur = "";
    private List<Periode> periodes = new ArrayList<>();

    @JsonIgnore
    private Cours cours;

    public Groupe() {}

    public Groupe(String nom, String professeur, List<Periode> periodes) {
        this.nom = nom;
        setProfesseur(professeur);
        setPeriodes(periodes);
    }

    public String getNom() {
        return nom;
    }

    public void setNom(String nom) {
        this.nom = nom;
    }

    public String getProfesseur() {
        return professeur;
    }

    public void setProfesseur(String professeur) {
        this.professeur = (professeur != null) ? professeur : "";
    }

    public List<Periode> getPeriodes() {
        return periodes;
    }

    public void setPeriodes(List<Periode> periodes) {
        this.periodes = (periodes != null) ? periodes : new ArrayList<>();
    }

    @JsonIgnore
    public Cours getCours() {
        return cours;
    }

    @JsonIgnore
    public void setCours(Cours cours) {
        this.cours = cours;
    }
}
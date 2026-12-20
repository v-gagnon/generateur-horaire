package com.vincentgagnon.horaires;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public class Periode {
    private String jour;
    private int hDebut;
    private int mDebut;
    private int hFin;
    private int mFin;
    private String local = "";

    public Periode() {}

    public Periode(String jour, int hDebut, int mDebut, int hFin, int mFin) {
        this(jour, hDebut, mDebut, hFin, mFin, "");
    }

    public Periode(String jour, int hDebut, int mDebut, int hFin, int mFin, String local) {
        this.jour = jour;
        this.hDebut = hDebut;
        this.mDebut = mDebut;
        this.hFin = hFin;
        this.mFin = mFin;
        setLocal(local);
    }

    public String getJour() {
        return jour;
    }

    public void setJour(String jour) {
        this.jour = jour;
    }

    @JsonProperty("hDebut")
    public int getHDebut() {
        return hDebut;
    }

    @JsonProperty("hDebut")
    public void setHDebut(int hDebut) {
        this.hDebut = hDebut;
    }

    @JsonProperty("mDebut")
    public int getMDebut() {
        return mDebut;
    }

    @JsonProperty("mDebut")
    public void setMDebut(int mDebut) {
        this.mDebut = mDebut;
    }

    @JsonProperty("hFin")
    public int getHFin() {
        return hFin;
    }

    @JsonProperty("hFin")
    public void setHFin(int hFin) {
        this.hFin = hFin;
    }

    @JsonProperty("mFin")
    public int getMFin() {
        return mFin;
    }

    @JsonProperty("mFin")
    public void setMFin(int mFin) {
        this.mFin = mFin;
    }

    public String getLocal() {
        return local;
    }

    public void setLocal(String local) {
        this.local = (local != null) ? local : "";
    }

    // Désérialisation du format "HH:MM" envoyé par le formulaire JS
    @JsonSetter("debut")
    public void setDebut(String debut) {
        if (debut == null || !debut.contains(":")) return;
        String[] parts = debut.trim().split(":");
        this.hDebut = Integer.parseInt(parts[0].trim());
        this.mDebut = Integer.parseInt(parts[1].trim());
    }

    @JsonSetter("fin")
    public void setFin(String fin) {
        if (fin == null || !fin.contains(":")) return;
        String[] parts = fin.trim().split(":");
        this.hFin = Integer.parseInt(parts[0].trim());
        this.mFin = Integer.parseInt(parts[1].trim());
    }

    @JsonIgnore
    public List<Periode> getBlocsHoraire() {
        List<Periode> blocs = new ArrayList<>();
        int debutMin = hDebut * 60 + mDebut;
        int finMin = hFin * 60 + mFin;

        for (int t = debutMin; t < finMin; t += 30) {
            int next = Math.min(t + 30, finMin);
            blocs.add(new Periode(jour, t / 60, t % 60, next / 60, next % 60));
        }
        return blocs;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Periode other)) return false;
        return hDebut == other.hDebut
                && mDebut == other.mDebut
                && hFin == other.hFin
                && mFin == other.mFin
                && Objects.equals(jour, other.jour);
    }

    @Override
    public int hashCode() {
        return Objects.hash(jour, hDebut, mDebut, hFin, mFin);
    }
}
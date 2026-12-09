package it.repository.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

/** Fase 1: documento JSON unico del repository (riga con id = 1). */
@Entity
@Table(name = "app_state")
public class AppState {

    @Id
    private Integer id;

    @Column(name = "saved_at", nullable = false)
    private long savedAt;

    @Lob
    @Column(name = "payload", nullable = false)
    private String payload;

    protected AppState() { }

    public AppState(Integer id, long savedAt, String payload) {
        this.id = id;
        this.savedAt = savedAt;
        this.payload = payload;
    }

    public Integer getId() { return id; }
    public long getSavedAt() { return savedAt; }
    public String getPayload() { return payload; }
}

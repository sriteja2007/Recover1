import { beforeEach, describe, expect, it } from 'vitest';
import { DemoRepository } from '@/data/demoRepository';
import { resetClientRateLimits } from '@/domain/validation';

describe('DemoRepository end-to-end domain behavior', () => {
  let repo: DemoRepository;

  beforeEach(async () => {
    window.localStorage.clear();
    resetClientRateLimits();
    repo = new DemoRepository();
    await repo.resetDemoData();
  });

  it('hides verification prompts on items owned by other users when viewed by students', async () => {
    const staffItem = await repo.getItemById('item-found-sony-xm4');
    expect(staffItem).not.toBeNull();
    expect(staffItem?.verificationPrompt).toBeNull();

    await repo.switchDemoRole('staff');
    const staffView = await repo.getItemById('item-found-sony-xm4');
    expect(staffView?.verificationPrompt).toBeTruthy();
  });

  it('completes report -> match -> claim -> staff approval -> handover -> return -> reset', async () => {
    const lostCalc = await repo.createItem({
      kind: 'lost',
      title: 'Casio fx-991ES Scientific Calculator',
      category: 'Electronics',
      color: 'Silver',
      brand: 'Casio',
      description: 'Left my silver Casio fx-991ES calculator in LHC-204 after quiz.',
      campusZone: 'Lecture Hall Complex (LHC)',
      areaHint: 'Hall LHC-204',
      eventDate: new Date().toISOString().slice(0, 10),
    });

    const matches = await repo.getMatchesForItem(lostCalc.id);
    expect(matches.length).toBeGreaterThan(0);
    const foundCalc = matches[0].targetItem;
    expect(foundCalc.id).toBe('item-found-casio-calc');

    const claim = await repo.submitClaim({
      itemId: foundCalc.id,
      matchedReportId: lostCalc.id,
      ownershipStatement: 'I left my silver Casio fx-991ES calculator under row 3 in LHC-204.',
      identifyingDetails: 'Initials AK etched on back slide cover',
    });
    expect(claim.status).toBe('submitted');

    // Duplicate claim by same student must fail
    await expect(
      repo.submitClaim({
        itemId: foundCalc.id,
        ownershipStatement: 'Trying duplicate claim submission for the same calculator.',
        identifyingDetails: 'AK etched on slide',
      }),
    ).rejects.toThrow(/active claim/i);

    // Student cannot approve their own claim
    await expect(repo.reviewClaim({ claimId: claim.id, decision: 'approved' })).rejects.toThrow(
      /Unauthorized/,
    );

    // Staff approves
    await repo.switchDemoRole('staff');
    const approved = await repo.reviewClaim({
      claimId: claim.id,
      decision: 'approved',
      staffNotes: 'Initials AK verified on slide cover.',
    });
    expect(approved.status).toBe('approved');
    expect(approved.handoverCode).toMatch(/^CR\d{4}$/);

    // Wrong code fails
    await expect(repo.confirmHandover(claim.id, 'WRONG1')).rejects.toThrow(/does not match/);

    // Correct code marks item returned
    const handedOver = await repo.confirmHandover(claim.id, approved.handoverCode!);
    expect(handedOver.status).toBe('handed_over');

    const updatedFound = await repo.getItemById(foundCalc.id);
    expect(updatedFound?.status).toBe('returned');

    // Reset sample data restores clean baseline
    await repo.resetDemoData();
    const restoredFound = await repo.getItemById('item-found-casio-calc');
    expect(restoredFound?.status).toBe('open');
  });
});
